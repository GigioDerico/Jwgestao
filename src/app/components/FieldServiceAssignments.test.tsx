import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import type { FieldServiceAssignment } from '../types';
import { FieldServiceAssignments } from './FieldServiceAssignments';

vi.mock('../lib/api', () => ({
  api: {
    getFieldServiceAssignments: vi.fn(),
    getFieldServiceGroups: vi.fn(),
    getMembers: vi.fn(),
    deleteFieldServiceAssignment: vi.fn(),
    createFieldServiceAssignment: vi.fn(),
  },
}));

it('removes Wednesday and Thursday from the saved month and lets Thursday be added back', async () => {
  const row = (id: string, category: string): FieldServiceAssignment => ({
    id,
    category,
    weekday: category,
    time: '08:45',
    responsible: 'A definir',
    location: 'Salão do Reino',
  });
  const wednesday = row('wednesday', 'Quarta-feira');
  const thursday = row('thursday', 'Quinta-feira');
  let saved = [row('monday', 'Segunda-feira'), wednesday, thursday];
  vi.mocked(api.getMembers).mockResolvedValue([]);
  vi.mocked(api.getFieldServiceGroups).mockResolvedValue([]);
  vi.mocked(api.getFieldServiceAssignments).mockImplementation(async () => saved);
  vi.mocked(api.deleteFieldServiceAssignment).mockImplementation(async id => {
    saved = saved.filter(assignment => assignment.id !== id);
  });
  vi.mocked(api.createFieldServiceAssignment).mockImplementation(async () => {
    saved = [...saved, thursday];
    return thursday;
  });
  vi.spyOn(window, 'confirm').mockReturnValue(true);

  const firstView = render(<FieldServiceAssignments />);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Excluir Quarta-feira' }))[0]);
  await screen.findByRole('button', { name: 'Adicionar quarta-feira' });
  fireEvent.click(screen.getAllByRole('button', { name: 'Excluir Quinta-feira' })[0]);
  await screen.findByRole('button', { name: 'Adicionar quinta-feira' });
  expect(screen.queryByText('Quarta-feira', { exact: true })).toBeNull();
  expect(screen.queryByText('Quinta-feira', { exact: true })).toBeNull();

  firstView.unmount();
  render(<FieldServiceAssignments />);
  fireEvent.click(await screen.findByRole('button', { name: 'Adicionar quinta-feira' }));
  await screen.findAllByRole('button', { name: 'Excluir Quinta-feira' });
  expect(screen.queryByText('Quarta-feira', { exact: true })).toBeNull();
  expect(api.createFieldServiceAssignment).toHaveBeenCalledWith(
    expect.objectContaining({ category: 'Quinta-feira' }),
  );
});
