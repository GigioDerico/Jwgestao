import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, type FieldServiceGroupOption } from '../lib/api';
import { downloadElementAsImage, downloadElementAsPdf } from '../lib/dom-export';
import { buildFieldServiceWeekdayRow, FIELD_SERVICE_WEEKDAYS, getSaturdaysForMonth, type FieldServiceWeekday } from '../lib/field-service-calendar';
import { filterMembersEligibleForAssignments } from '../lib/assignment-member-eligibility';
import { ExportActions } from './ExportActions';
import type { FieldServiceAssignment } from '../types';

const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

type FieldServiceCategory =
  | FieldServiceWeekday['category']
  | 'Sábado'
  | 'Domingo'
  | 'Sábado - Rural';

interface FieldServiceTemplateRow {
  key: string;
  category: FieldServiceCategory;
  assignment: FieldServiceAssignment | null;
  dayLabel: string;
  displayTime: string;
  displayResponsible: string;
  displayResponsible2: string | null;
  displayLocation: string;
  groupName?: string;
}

const CATEGORY_COLORS: Record<FieldServiceCategory, { bg: string; header: string; border: string }> = {
  'Segunda-feira': { bg: 'bg-emerald-50/40', header: 'bg-emerald-500', border: 'border-emerald-200' },
  'Terça-feira': { bg: 'bg-emerald-50/50', header: 'bg-emerald-600', border: 'border-emerald-200' },
  'Quarta-feira': { bg: 'bg-teal-50/50', header: 'bg-teal-600', border: 'border-teal-200' },
  'Quinta-feira': { bg: 'bg-sky-50/50', header: 'bg-sky-600', border: 'border-sky-200' },
  'Sexta-feira': { bg: 'bg-cyan-50/50', header: 'bg-cyan-600', border: 'border-cyan-200' },
  'Sábado': { bg: 'bg-green-50/50', header: 'bg-green-600', border: 'border-green-200' },
  'Sábado - Rural': { bg: 'bg-lime-50/50', header: 'bg-lime-600', border: 'border-lime-200' },
  'Domingo': { bg: 'bg-emerald-50/50', header: 'bg-emerald-700', border: 'border-emerald-200' },
};

const OPTIONAL_WEEKDAYS = FIELD_SERVICE_WEEKDAYS.filter(day => day.optional);

const FIXED_RESPONSIBLE_OPTIONS = ['Irmãs Pioneiras', 'Superintendente'] as const;
const FIELD_SERVICE_FONT_FAMILY = 'Calibri, Arial, sans-serif';
const MIN_FONT_SIZE = '0.875rem';

export function FieldServiceAssignments({
  canCreate = true,
  canEdit = true,
  canExportImage = true,
  canExportPdf = true,
}: {
  canCreate?: boolean;
  canEdit?: boolean;
  canExportImage?: boolean;
  canExportPdf?: boolean;
}) {
  const today = new Date();
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [data, setData] = useState<FieldServiceAssignment[]>([]);
  const [members, setMembers] = useState<{ id: string; full_name: string }[]>([]);
  const [groups, setGroups] = useState<FieldServiceGroupOption[]>([]);
  const [memberEditModal, setMemberEditModal] = useState<{
    id: string;
    field: 'responsible' | 'responsible_2';
    currentValue: string;
  } | null>(null);
  const [textEditModal, setTextEditModal] = useState<{
    id: string;
    field: 'time' | 'location';
    label: string;
    currentValue: string;
  } | null>(null);
  const [addSundayGroupModal, setAddSundayGroupModal] = useState(false);
  const [addSaturdayModal, setAddSaturdayModal] = useState(false);
  const [addRuralSaturdayModal, setAddRuralSaturdayModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [groupsLoaded, setGroupsLoaded] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<'image' | 'pdf' | null>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  const fetchGroups = async () => {
    try {
      const rows = await api.getFieldServiceGroups();
      setGroups(rows);
    } catch (err) {
      console.error(err);
      toast.error('Erro ao carregar grupos de serviço.');
    } finally {
      setGroupsLoaded(true);
    }
  };

  useEffect(() => {
    api
      .getMembers()
      .then(rawMembers =>
        setMembers(
          filterMembersEligibleForAssignments(rawMembers || []).map((member: any) => ({
            id: member.id,
            full_name: member.full_name,
          })),
        ),
      )
      .catch(error => {
        console.error(error);
        toast.error('Erro ao carregar membros.');
      });
  }, []);

  useEffect(() => {
    fetchGroups();
  }, [currentMonth, currentYear]);

  useEffect(() => {
    let active = true;
    api.getFieldServiceAssignments(currentMonth, currentYear)
      .then(rows => {
        if (active) setData(rows);
      })
      .catch(error => {
        if (!active) return;
        console.error(error);
        toast.error('Erro ao carregar saídas de campo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentMonth, currentYear]);

  const prevMonth = () => {
    setLoading(true);
    setData([]);
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(value => value - 1);
      return;
    }

    setCurrentMonth(value => value - 1);
  };

  const nextMonth = () => {
    setLoading(true);
    setData([]);
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(value => value + 1);
      return;
    }

    setCurrentMonth(value => value + 1);
  };

  const ensureAssignmentExists = (assignment: FieldServiceAssignment | null) => {
    if (assignment) {
      return true;
    }

    toast.error('Clique em "Gerar mês" para criar a estrutura deste mês.');
    return false;
  };

  const findMemberIdByName = (fullName: string) => {
    if (!fullName || fullName === 'A definir') {
      return null;
    }

    return members.find(member => member.full_name === fullName)?.id || null;
  };

  const handleGenerateMonth = async () => {
    if (!canCreate) {
      return;
    }

    try {
      setGenerating(true);
      const result = await api.ensureFieldServiceAssignmentsForMonth(currentMonth, currentYear);
      setData(result.assignments);

      if (result.createdCount > 0) {
        toast.success(`${result.createdCount} linha(s) criada(s) para ${MONTHS[currentMonth]} ${currentYear}.`);
      } else {
        toast.success('Este mês já estava completo.');
      }
    } catch (err: any) {
      toast.error(err.message || 'Erro ao gerar as saídas do mês.');
    } finally {
      setGenerating(false);
    }
  };

  const handleEditResponsible = (
    assignment: FieldServiceAssignment | null,
    field: 'responsible' | 'responsible_2' = 'responsible',
  ) => {
    if (!canEdit) {
      return;
    }

    if (!ensureAssignmentExists(assignment)) {
      return;
    }

    const rawValue = field === 'responsible' ? assignment.responsible : assignment.responsible2;

    setMemberEditModal({
      id: assignment.id,
      field,
      currentValue: rawValue && rawValue !== 'A definir' ? rawValue : '',
    });
  };

  const handleSaveResponsible = async (newValue: string) => {
    if (!memberEditModal) {
      return;
    }

    const isSecond = memberEditModal.field === 'responsible_2';
    const payload = isSecond
      ? {
        responsible_2: newValue || null,
        responsible_2_member_id: newValue ? findMemberIdByName(newValue) : null,
      }
      : {
        responsible: newValue || 'A definir',
        responsible_member_id: newValue ? findMemberIdByName(newValue) : null,
      };

    try {
      setSaving(true);
      const updated = await api.updateFieldServiceAssignment(memberEditModal.id, payload);
      setData(prev => prev.map(item => (item.id === memberEditModal.id ? updated : item)));
      setMemberEditModal(null);
      toast.success(isSecond ? '2º dirigente atualizado!' : 'Responsável atualizado!');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao atualizar responsável.');
    } finally {
      setSaving(false);
    }
  };

  const handleEditText = (
    assignment: FieldServiceAssignment | null,
    field: 'time' | 'location',
    label: string
  ) => {
    if (!canEdit) {
      return;
    }

    if (!ensureAssignmentExists(assignment)) {
      return;
    }

    setTextEditModal({
      id: assignment.id,
      field,
      label,
      currentValue: assignment[field],
    });
  };

  const handleSaveText = async (newValue: string) => {
    if (!textEditModal) {
      return;
    }

    try {
      setSaving(true);
      const updated = await api.updateFieldServiceAssignment(textEditModal.id, {
        [textEditModal.field]: newValue,
      } as any);
      setData(prev => prev.map(item => (item.id === textEditModal.id ? updated : item)));
      setTextEditModal(null);
      toast.success(`${textEditModal.label} atualizado!`);
    } catch (err: any) {
      toast.error(err.message || `Erro ao atualizar ${textEditModal.label.toLowerCase()}.`);
    } finally {
      setSaving(false);
    }
  };

  const currentSundayNames = new Set(
    data
      .filter(item => item.category === 'Domingo')
      .map(item => item.responsible)
      .filter(Boolean)
  );
  const availableSundayGroups = groups.filter(group => !currentSundayNames.has(group.name));
  const saturdays = getSaturdaysForMonth(currentMonth, currentYear);
  const currentSaturdayLabels = new Set(
    data
      .filter(item => item.category === 'Sábado')
      .map(item => item.weekday)
      .filter(Boolean)
  );
  const availableSaturdays = saturdays.filter(saturday => !currentSaturdayLabels.has(saturday.label));
  const currentRuralSaturdayLabels = new Set(
    data
      .filter(item => item.category === 'Sábado - Rural')
      .map(item => item.weekday)
      .filter(Boolean)
  );
  const availableRuralSaturdays = saturdays.filter(saturday => !currentRuralSaturdayLabels.has(saturday.label));
  const missingOptionalWeekdays = OPTIONAL_WEEKDAYS.filter(day =>
    !data.some(item => item.category === day.category)
  );
  const hasFixedCategoriesGenerated = FIELD_SERVICE_WEEKDAYS.every(day =>
    day.optional || data.some(item => item.category === day.category)
  );
  const hasSaturdayRowsGenerated = saturdays.every(saturday =>
    data.some(item => item.category === 'Sábado' && item.weekday === saturday.label)
  );
  const hasSundayRowsGenerated = groupsLoaded && groups.every(group =>
    data.some(item => item.category === 'Domingo' && item.responsible === group.name)
  );
  const isMonthGenerated = hasFixedCategoriesGenerated && hasSaturdayRowsGenerated && hasSundayRowsGenerated;

  const handleAddSundayGroup = async (groupName: string) => {
    if (!canCreate) {
      return;
    }

    try {
      setSaving(true);
      const created = await api.createFieldServiceAssignment({
        month: currentMonth + 1,
        year: currentYear,
        weekday: 'Domingo',
        time: '08:30 / 08:45',
        responsible: groupName,
        responsible_member_id: null,
        location: '',
        category: 'Domingo',
      });
      setData(prev => [...prev, created]);
      setAddSundayGroupModal(false);
      toast.success('Grupo adicionado ao domingo.');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao adicionar grupo no domingo.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddWeekday = async (day: FieldServiceWeekday) => {
    if (!canCreate || loading || saving || generating) return;

    try {
      setSaving(true);
      const created = await api.createFieldServiceAssignment(
        buildFieldServiceWeekdayRow(day, currentMonth, currentYear),
      );
      setData(prev => [...prev, created]);
      toast.success(`${day.category} adicionada.`);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao adicionar saída de campo.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRow = async (id: string, category: string) => {
    if (!canCreate) return;
    if (!window.confirm(`Excluir esta linha de ${category}?`)) return;

    try {
      setSaving(true);
      await api.deleteFieldServiceAssignment(id);
      setData(prev => prev.filter(item => item.id !== id));
      toast.success(`Linha de ${category} excluída.`);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao excluir linha.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSaturday = async (weekday: string) => {
    if (!canCreate) {
      return;
    }

    try {
      setSaving(true);
      const created = await api.createFieldServiceAssignment({
        month: currentMonth + 1,
        year: currentYear,
        weekday,
        time: '16:30',
        responsible: 'A definir',
        responsible_member_id: null,
        location: 'Salão do Reino',
        category: 'Sábado',
      });
      setData(prev => [...prev, created]);
      setAddSaturdayModal(false);
      toast.success('Linha de sábado adicionada.');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao adicionar sábado.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddRuralSaturday = async (weekday: string) => {
    if (!canCreate) {
      return;
    }

    try {
      setSaving(true);
      const created = await api.createFieldServiceAssignment({
        month: currentMonth + 1,
        year: currentYear,
        weekday,
        time: '08:00',
        responsible: 'A definir',
        responsible_member_id: null,
        location: 'Salão do Reino',
        category: 'Sábado - Rural',
      });
      setData(prev => [...prev, created]);
      setAddRuralSaturdayModal(false);
      toast.success('Linha de sábado rural adicionada.');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao adicionar sábado rural.');
    } finally {
      setSaving(false);
    }
  };

  const buildRenderedGroups = () => {
    const renderedGroups: Array<{
      category: FieldServiceCategory;
      rows: FieldServiceTemplateRow[];
      emptyMessage?: string;
    }> = [];

    for (const day of FIELD_SERVICE_WEEKDAYS) {
      const { category } = day;
      const items = data.filter(item => item.category === category);
      if (day.optional && items.length === 0 && data.length > 0) continue;
      const defaults = buildFieldServiceWeekdayRow(day, currentMonth, currentYear);

      renderedGroups.push({
        category,
        rows: items.length > 0
          ? items.map(item => ({
            key: item.id,
            category,
            assignment: item,
            dayLabel: item.weekday,
            displayTime: item.time,
            displayResponsible: item.responsible,
            displayResponsible2: item.responsible2 || null,
            displayLocation: item.location,
          }))
          : [{
            key: `placeholder-${category}`,
            category,
            assignment: null,
            dayLabel: category,
            displayTime: defaults.time,
            displayResponsible: defaults.responsible,
            displayResponsible2: null,
            displayLocation: defaults.location,
          }],
      });
    }

    const saturdayItems = data.filter(item => item.category === 'Sábado');
    const saturdayOrder = new Map(saturdays.map((saturday, index) => [saturday.label, index]));
    const saturdayRows: FieldServiceTemplateRow[] = saturdayItems
      .slice()
      .sort((a, b) => (saturdayOrder.get(a.weekday) ?? 99) - (saturdayOrder.get(b.weekday) ?? 99))
      .map(item => ({
        key: item.id,
        category: 'Sábado',
        assignment: item,
        dayLabel: item.weekday,
        displayTime: item.time,
        displayResponsible: item.responsible,
        displayResponsible2: item.responsible2 || null,
        displayLocation: item.location,
      }));

    renderedGroups.push({
      category: 'Sábado',
      rows: saturdayRows,
      emptyMessage: saturdayRows.length === 0 ? 'Nenhuma linha de sábado adicionada neste mês.' : undefined,
    });

    const ruralItems = data.filter(item => item.category === 'Sábado - Rural');
    renderedGroups.push({
      category: 'Sábado - Rural',
      rows: ruralItems.map(item => ({
        key: item.id,
        category: 'Sábado - Rural',
        assignment: item,
        dayLabel: item.weekday,
        displayTime: item.time,
        displayResponsible: item.responsible,
        displayResponsible2: item.responsible2 || null,
        displayLocation: item.location,
      })),
      emptyMessage: ruralItems.length === 0 ? 'Nenhuma linha de sábado rural adicionada neste mês.' : undefined,
    });

    const sundayItems = data.filter(item => item.category === 'Domingo');
    const sundayRows: FieldServiceTemplateRow[] = sundayItems
      .slice()
      .sort((a, b) => a.responsible.localeCompare(b.responsible))
      .map(item => ({
        key: item.id,
        category: 'Domingo',
        assignment: item,
        dayLabel: 'Domingo',
        displayTime: item.time,
        displayResponsible: item.responsible,
        displayResponsible2: null,
        displayLocation: item.location,
        groupName: item.responsible,
      }));

    renderedGroups.push({
      category: 'Domingo',
      rows: sundayRows,
      emptyMessage: sundayRows.length === 0 ? 'Nenhum grupo adicionado ao domingo neste mês.' : undefined,
    });

    return renderedGroups;
  };

  const renderedGroups = buildRenderedGroups();

  const renderTextButton = (
    row: FieldServiceTemplateRow,
    field: 'time' | 'location',
    label: string,
    value: string,
    emptyFallback: string,
    textAlign: 'left' | 'center' = 'left'
  ) => {
    const alignmentClass =
      textAlign === 'center'
        ? 'flex w-full items-center justify-center'
        : 'w-full text-left';

    if (!canEdit) {
      return (
        <div className={`${alignmentClass} rounded-lg px-3 py-2 ${row.assignment ? 'text-gray-700' : 'text-gray-400'}`}>
          <span className={value ? '' : 'italic'}>{value || emptyFallback}</span>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={() => handleEditText(row.assignment, field, label)}
        disabled={loading || generating || saving}
        className={`${alignmentClass} rounded-lg px-3 py-1.5 transition-colors ${row.assignment ? 'text-gray-700 hover:bg-green-100/70' : 'text-gray-400 hover:bg-gray-50'} disabled:cursor-not-allowed disabled:opacity-60`}
      >
        <span className={value ? '' : 'italic'}>{value || emptyFallback}</span>
      </button>
    );
  };

  const renderResponsibleButton = (row: FieldServiceTemplateRow) => {
    const hasSecond = Boolean(row.displayResponsible2);

    if (!canEdit) {
      return (
        <div className={`w-full rounded-lg px-3 py-2 text-left ${row.assignment ? 'text-gray-700' : 'text-gray-400'}`}>
          <span className={row.displayResponsible === 'A definir' ? 'italic' : ''}>{row.displayResponsible}</span>
          {hasSecond && <span className="text-gray-700"> / {row.displayResponsible2}</span>}
        </div>
      );
    }

    return (
      <div className="w-full">
        <div className="flex flex-wrap items-center">
          <button
            type="button"
            onClick={() => handleEditResponsible(row.assignment, 'responsible')}
            disabled={loading || generating || saving}
            className={`rounded-lg px-3 py-1.5 text-left transition-colors ${row.assignment ? 'text-gray-700 hover:bg-green-100/70' : 'text-gray-400 hover:bg-gray-50'} disabled:cursor-not-allowed disabled:opacity-60`}
          >
            <span className={row.displayResponsible === 'A definir' ? 'italic' : ''}>{row.displayResponsible}</span>
          </button>
          {hasSecond && (
            <>
              <span className="text-gray-400">/</span>
              <button
                type="button"
                onClick={() => handleEditResponsible(row.assignment, 'responsible_2')}
                disabled={loading || generating || saving}
                className="rounded-lg px-3 py-1.5 text-left text-gray-700 transition-colors hover:bg-green-100/70 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {row.displayResponsible2}
              </button>
            </>
          )}
        </div>
        {!hasSecond && row.assignment && (
          <button
            type="button"
            onClick={() => handleEditResponsible(row.assignment, 'responsible_2')}
            disabled={loading || generating || saving}
            className="ml-3 text-gray-400 transition-colors hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-60"
            style={{ fontSize: '0.75rem' }}
          >
            + 2º dirigente
          </button>
        )}
      </div>
    );
  };

  const handleExport = async (type: 'image' | 'pdf') => {
    if (!exportRef.current) {
      toast.error('Não foi possível preparar a exportação.');
      return;
    }

    const baseFilename = `saida-campo-${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;

    setExporting(type);
    try {
      if (type === 'image') {
        await downloadElementAsImage(exportRef.current, `${baseFilename}.jpg`);
        toast.success('Imagem JPG gerada com sucesso.');
      } else {
        await downloadElementAsPdf(exportRef.current, `${baseFilename}.pdf`);
        toast.success('PDF gerado com sucesso.');
      }
    } catch (error: any) {
      toast.error(error?.message || 'Não foi possível exportar a saída de campo.');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="relative space-y-4" style={{ fontFamily: FIELD_SERVICE_FONT_FAMILY }}>
      <div className="bg-card rounded-xl border border-border p-3 flex items-center justify-between shadow-sm">
        <button onClick={prevMonth} disabled={saving || generating} aria-label="Mês anterior" className="p-2 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-40">
          <ChevronLeft size={18} className="text-gray-600" />
        </button>
        <h3 className="text-foreground" style={{ fontSize: '1rem' }}>
          {MONTHS[currentMonth]} {currentYear}
        </h3>
        <button onClick={nextMonth} disabled={saving || generating} aria-label="Próximo mês" className="p-2 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-40">
          <ChevronRight size={18} className="text-gray-600" />
        </button>
      </div>

      {(canExportImage || canExportPdf) && (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-foreground font-medium" style={{ fontSize: '0.9rem' }}>
              Exportação do mês visível
            </p>
            <p className="text-muted-foreground" style={{ fontSize: MIN_FONT_SIZE }}>
              Exporta todas as seções da saída de campo do mês atualmente selecionado.
            </p>
          </div>
          <ExportActions
            onExportImage={() => handleExport('image')}
            onExportPdf={() => handleExport('pdf')}
            exporting={exporting}
            disabled={loading}
            imageDisabled={!canExportImage}
            pdfDisabled={!canExportPdf}
          />
        </div>
      )}

      {canCreate && !isMonthGenerated && (
        <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
          <div className="border-b border-border px-4 py-3 md:flex md:items-center md:justify-between">
            <div>
              <h4 className="text-foreground" style={{ fontSize: '0.95rem' }}>Gerar saídas do mês</h4>
              <p className="text-muted-foreground" style={{ fontSize: MIN_FONT_SIZE }}>
                Meses novos incluem quarta e quinta, que podem ser excluídas. Sábado segue o calendário e domingo tem uma linha por grupo.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateMonth}
              disabled={loading || generating || saving}
              className="mt-3 inline-flex items-center rounded-lg bg-primary px-4 py-2 text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 md:mt-0"
              style={{ fontSize: MIN_FONT_SIZE }}
            >
              {generating ? 'Gerando...' : 'Gerar mês'}
            </button>
          </div>
          <div className="px-4 py-3">
            <p className="text-muted-foreground" style={{ fontSize: MIN_FONT_SIZE }}>
              {loading
                ? 'Carregando saídas salvas deste mês...'
                : 'Antes da geração, a tela já mostra a estrutura esperada. Clique em uma linha não gerada para ver a orientação.'}
            </p>
          </div>
        </div>
      )}

      <div className="rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 px-4 py-4 text-center shadow-sm">
        <h2 className="font-semibold uppercase text-white" style={{ fontSize: '1.35rem', lineHeight: 1.1 }}>
          Saída de Campo
        </h2>
        <p className="mt-1 font-semibold text-white/90" style={{ fontSize: '0.95rem', lineHeight: 1.1 }}>
          {MONTHS[currentMonth]}
        </p>
      </div>

      {canCreate && !loading && data.length > 0 && missingOptionalWeekdays.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {missingOptionalWeekdays.map(day => (
            <button
              key={day.category}
              type="button"
              onClick={() => handleAddWeekday(day)}
              disabled={saving || generating}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground hover:bg-muted disabled:opacity-60"
            >
              <Plus size={14} />
              Adicionar {day.category.toLocaleLowerCase('pt-BR')}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-border bg-card p-12 text-center text-muted-foreground">
          Carregando saídas de campo...
        </div>
      ) : (
        <div className="space-y-3">
          {renderedGroups.map(group => {
            const colors = CATEGORY_COLORS[group.category];
            const isSunday = group.category === 'Domingo';
            const isSaturday = group.category === 'Sábado';
            const isRural = group.category === 'Sábado - Rural';
            const canDeleteRows = canCreate && (isSunday || isRural || isSaturday ||
              OPTIONAL_WEEKDAYS.some(day => day.category === group.category));
            const hasActionsColumn = canDeleteRows && !isSunday;

            return (
              <div key={group.category} className={`bg-white rounded-xl border ${colors.border} overflow-hidden`}>
                <div className={`${colors.header} relative px-4 py-2`}>
                  <h4 className="text-center text-white tracking-wide" style={{ fontSize: MIN_FONT_SIZE }}>
                    {group.category}
                  </h4>
                  {canCreate && (isSunday || isSaturday || isRural) && (
                    <div className="absolute inset-y-0 right-4 flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          if (isSunday) {
                            if (availableSundayGroups.length === 0) {
                              toast.error('Não há grupos disponíveis para adicionar neste mês.');
                              return;
                            }
                            setAddSundayGroupModal(true);
                            return;
                          }

                          if (isSaturday) {
                            if (availableSaturdays.length === 0) {
                              toast.error('Todos os sábados deste mês já foram adicionados.');
                              return;
                            }
                            setAddSaturdayModal(true);
                            return;
                          }

                          if (availableRuralSaturdays.length === 0) {
                            toast.error('Todos os sábados deste mês já foram usados no sábado rural.');
                            return;
                          }
                          setAddRuralSaturdayModal(true);
                        }}
                        disabled={saving || generating}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
                        style={{ fontSize: MIN_FONT_SIZE }}
                      >
                        <Plus size={12} />
                        {isSunday ? 'Adicionar grupo' : 'Adicionar linha'}
                      </button>
                    </div>
                  )}
                </div>

                {group.emptyMessage && group.rows.length === 0 ? (
                  <div className="px-4 py-4 text-gray-500" style={{ fontSize: MIN_FONT_SIZE }}>
                    {group.emptyMessage}
                  </div>
                ) : (
                  <>
                    <div className="hidden sm:block">
                      <table className="w-full" style={{ fontSize: MIN_FONT_SIZE }}>
                        <thead>
                          {isSunday ? (
                            <tr className="bg-gray-50 text-gray-500 border-b border-gray-200">
                              <th className="px-4 py-1.5 text-left" style={{ width: '30%' }}>
                                Grupo
                              </th>
                              <th className="px-3 py-1.5 text-center" style={{ width: '30%' }}>
                                Horário
                              </th>
                              <th className="px-3 py-1.5 text-center" style={{ width: '30%' }}>
                                Local
                              </th>
                              {canCreate && <th style={{ width: '10%' }} />}
                            </tr>
                          ) : (
                            <tr className="bg-gray-50 text-gray-500 border-b border-gray-200">
                              <th className="px-4 py-1.5 text-left" style={{ width: hasActionsColumn ? '22%' : '25%' }}>
                                Dia
                              </th>
                              <th className="px-3 py-1.5 text-center" style={{ width: hasActionsColumn ? '22%' : '25%' }}>
                                Horário
                              </th>
                              <th className="px-3 py-1.5 text-left" style={{ width: hasActionsColumn ? '22%' : '25%' }}>
                                Responsável
                              </th>
                              <th className="px-3 py-1.5 text-left" style={{ width: hasActionsColumn ? '22%' : '25%' }}>
                                Local
                              </th>
                              {hasActionsColumn && <th style={{ width: '12%' }} />}
                            </tr>
                          )}
                        </thead>
                        <tbody>
                          {group.rows.map((row, index) => (
                            <tr
                              key={row.key}
                              className={`border-b border-gray-200 ${index % 2 === 0 ? colors.bg : 'bg-white'} transition-colors hover:bg-green-50/60`}
                            >
                              {isSunday ? (
                                <>
                                  <td className="px-4 py-1.5 text-gray-700">
                                    {row.groupName}
                                    {!row.assignment && (
                                      <span className="ml-2 text-gray-400" style={{ fontSize: MIN_FONT_SIZE }}>
                                        • não gerada
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-1.5 text-center">
                                    {renderTextButton(row, 'time', 'Horário', row.displayTime, 'A definir', 'center')}
                                  </td>
                                  <td className="px-3 py-1.5 text-center">
                                    {renderTextButton(row, 'location', 'Local', row.displayLocation, 'Sem local', 'center')}
                                  </td>
                                  {canCreate && (
                                    <td className="px-2 py-1.5 text-center">
                                      {row.assignment && (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteRow(row.assignment!.id, 'domingo')}
                                          disabled={saving}
                                          className="inline-flex items-center justify-center rounded p-1 text-red-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                                          title="Excluir linha"
                                        >
                                          <Trash2 size={13} />
                                        </button>
                                      )}
                                    </td>
                                  )}
                                </>
                              ) : (
                                <>
                                  <td className="px-4 py-1.5 text-gray-700">
                                    {row.dayLabel}
                                    {!row.assignment && (
                                      <span className="ml-2 text-gray-400" style={{ fontSize: MIN_FONT_SIZE }}>
                                        • não gerada
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-1.5 text-center">
                                    {renderTextButton(row, 'time', 'Horário', row.displayTime, 'A definir', 'center')}
                                  </td>
                                  <td className="px-3 py-1.5">
                                    {renderResponsibleButton(row)}
                                  </td>
                                  <td className="px-3 py-1.5">
                                    {renderTextButton(row, 'location', 'Local', row.displayLocation, 'Sem local')}
                                  </td>
                                  {hasActionsColumn && (
                                    <td className="px-2 py-1.5 text-center">
                                      {row.assignment && (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteRow(row.assignment!.id, group.category.toLocaleLowerCase('pt-BR'))}
                                          disabled={saving || generating}
                                          className="inline-flex items-center justify-center rounded p-1 text-red-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                                          title="Excluir linha"
                                          aria-label={`Excluir ${row.dayLabel}`}
                                        >
                                          <Trash2 size={13} />
                                        </button>
                                      )}
                                    </td>
                                  )}
                                </>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="sm:hidden divide-y divide-gray-50">
                      {group.rows.map(row => (
                        <div key={row.key} className="p-2.5">
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="text-gray-800" style={{ fontSize: MIN_FONT_SIZE }}>
                              {isSunday ? row.groupName : row.dayLabel}
                            </span>
                            <div className="flex items-center gap-2">
                              {!row.assignment && (
                                <span className="text-gray-400" style={{ fontSize: MIN_FONT_SIZE }}>
                                  não gerada
                                </span>
                              )}
                              {canDeleteRows && row.assignment && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRow(row.assignment!.id, group.category.toLocaleLowerCase('pt-BR'))}
                                  disabled={saving || generating}
                                  className="inline-flex items-center justify-center rounded p-1 text-red-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                                  title="Excluir linha"
                                  aria-label={`Excluir ${row.groupName || row.dayLabel}`}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2">
                              <span className="w-20 shrink-0 text-gray-500" style={{ fontSize: MIN_FONT_SIZE }}>Horário</span>
                              <div className="flex-1">
                                {renderTextButton(row, 'time', 'Horário', row.displayTime, 'A definir', 'center')}
                              </div>
                            </div>
                            {!isSunday && (
                              <div className="flex items-center gap-2">
                                <span className="w-20 shrink-0 text-gray-500" style={{ fontSize: MIN_FONT_SIZE }}>Responsável</span>
                                <div className="flex-1">
                                  {renderResponsibleButton(row)}
                                </div>
                              </div>
                            )}
                            <div className="flex items-center gap-2">
                              <span className="w-20 shrink-0 text-gray-500" style={{ fontSize: MIN_FONT_SIZE }}>Local</span>
                              <div className="flex-1">
                                {renderTextButton(row, 'location', 'Local', row.displayLocation, 'Sem local')}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="bg-gradient-to-r from-emerald-600 to-green-600 rounded-xl p-4 text-center">
        <p className="text-white/90 italic" style={{ fontSize: MIN_FONT_SIZE }}>
          "Portanto, vão e façam discípulos de pessoas de todas as nações... ensinando-as a obedecer a todas as coisas que lhes ordenei."
        </p>
        <p className="text-white/70 mt-1" style={{ fontSize: MIN_FONT_SIZE }}>— Mateus 28:19,20</p>
      </div>

      {canEdit && memberEditModal && (
        <MemberSelectModal
          label={
            memberEditModal.field === 'responsible_2'
              ? '2º Dirigente da Saída de Campo'
              : 'Responsável pela Saída de Campo'
          }
          currentValue={memberEditModal.currentValue}
          onClose={() => setMemberEditModal(null)}
          onSave={handleSaveResponsible}
          members={members}
          saving={saving}
          allowRemove={memberEditModal.field === 'responsible_2'}
          excludeName={
            memberEditModal.field === 'responsible_2'
              ? data.find(item => item.id === memberEditModal.id)?.responsible ?? null
              : data.find(item => item.id === memberEditModal.id)?.responsible2 ?? null
          }
        />
      )}

      {canEdit && textEditModal && (
        <TextEditModal
          label={textEditModal.label}
          currentValue={textEditModal.currentValue}
          onClose={() => setTextEditModal(null)}
          onSave={handleSaveText}
          saving={saving}
        />
      )}

      {canCreate && addSundayGroupModal && (
        <GroupSelectModal
          groups={availableSundayGroups}
          onClose={() => setAddSundayGroupModal(false)}
          onSave={handleAddSundayGroup}
          saving={saving}
        />
      )}

      {canCreate && addSaturdayModal && (
        <SaturdaySelectModal
          options={availableSaturdays.map(saturday => saturday.label)}
          onClose={() => setAddSaturdayModal(false)}
          onSave={handleAddSaturday}
          saving={saving}
        />
      )}

      {canCreate && addRuralSaturdayModal && (
        <SaturdaySelectModal
          options={availableRuralSaturdays.map(saturday => saturday.label)}
          onClose={() => setAddRuralSaturdayModal(false)}
          onSave={handleAddRuralSaturday}
          saving={saving}
        />
      )}

      <div className="pointer-events-none absolute -left-[10000px] top-0 w-[840px]" aria-hidden="true">
        <div
          ref={exportRef}
          data-export-pdf-mode="single-page"
          className="w-[840px] bg-white px-4 py-4 text-[#141414]"
          style={{ fontFamily: FIELD_SERVICE_FONT_FAMILY }}
        >
          <div className="overflow-hidden rounded-xl border border-green-700 bg-white">
            <div className="px-4 py-3 text-center" style={{ backgroundColor: '#047857' }}>
              <h2 className="font-semibold uppercase text-white" style={{ fontSize: '1.35rem', lineHeight: 1.1 }}>
                Saída de Campo
              </h2>
              <p className="mt-1 font-semibold text-white/90" style={{ fontSize: '0.98rem', lineHeight: 1.05 }}>
                {MONTHS[currentMonth]} {currentYear}
              </p>
            </div>
          </div>

          <div className="mt-3 space-y-2.5">
            {renderedGroups.map(group => {
              const colors = CATEGORY_COLORS[group.category];
              const isSunday = group.category === 'Domingo';

              return (
                <div key={`export-${group.category}`} className={`overflow-hidden rounded-xl border ${colors.border} bg-white`}>
                  <div className={`${colors.header} px-4 py-1.5`}>
                    <h4 className="text-center text-white tracking-wide" style={{ fontSize: '0.88rem', lineHeight: 1.1 }}>
                      {group.category}
                    </h4>
                  </div>

                  {group.emptyMessage && group.rows.length === 0 ? (
                    <div className="px-4 py-3 text-gray-500" style={{ fontSize: '0.84rem', lineHeight: 1.15 }}>
                      {group.emptyMessage}
                    </div>
                  ) : (
                    <table className="w-full" style={{ fontSize: '0.82rem', tableLayout: 'fixed' }}>
                      <thead>
                        {isSunday ? (
                          <tr className="bg-gray-50 text-gray-500 border-b border-gray-200">
                            <th className="px-3 py-1 text-left" style={{ width: '33.33%' }}>
                              Grupo
                            </th>
                            <th className="px-2.5 py-1 text-center" style={{ width: '33.33%' }}>
                              Horário
                            </th>
                            <th className="px-2.5 py-1 text-center" style={{ width: '33.33%' }}>
                              Local
                            </th>
                          </tr>
                        ) : (
                          <tr className="bg-gray-50 text-gray-500 border-b border-gray-200">
                            <th className="px-3 py-1 text-left" style={{ width: '25%' }}>
                              Dia
                            </th>
                            <th className="px-2.5 py-1 text-center" style={{ width: '25%' }}>
                              Horário
                            </th>
                            <th className="px-2.5 py-1 text-left" style={{ width: '25%' }}>
                              Responsável
                            </th>
                            <th className="px-2.5 py-1 text-left" style={{ width: '25%' }}>
                              Local
                            </th>
                          </tr>
                        )}
                      </thead>
                      <tbody>
                        {group.rows.map((row, index) => (
                          <tr
                            key={`export-row-${row.key}`}
                            className={`${index % 2 === 0 ? colors.bg : 'bg-white'} border-b border-gray-200`}
                          >
                            {isSunday ? (
                              <>
                                <td className="px-3 py-1 text-gray-700" style={{ lineHeight: 1.05 }}>
                                  {row.groupName}
                                  {!row.assignment && (
                                    <span className="ml-1.5 text-gray-400" style={{ fontSize: '0.74rem' }}>
                                      • não gerada
                                    </span>
                                  )}
                                </td>
                                <td className="px-2.5 py-1 text-center text-gray-700" style={{ lineHeight: 1.05 }}>{row.displayTime || 'A definir'}</td>
                                <td className="px-2.5 py-1 text-center text-gray-700" style={{ lineHeight: 1.05 }}>{row.displayLocation || 'Sem local'}</td>
                              </>
                            ) : (
                              <>
                                <td className="px-3 py-1 text-gray-700" style={{ lineHeight: 1.05 }}>
                                  {row.dayLabel}
                                  {!row.assignment && (
                                    <span className="ml-1.5 text-gray-400" style={{ fontSize: '0.74rem' }}>
                                      • não gerada
                                    </span>
                                  )}
                                </td>
                                <td className="px-2.5 py-1 text-center text-gray-700" style={{ lineHeight: 1.05 }}>{row.displayTime || 'A definir'}</td>
                                <td
                                  className="px-2.5 py-1 text-gray-700"
                                  style={{ lineHeight: 1.05, overflowWrap: 'break-word', wordBreak: 'break-word' }}
                                >
                                  {row.displayResponsible2
                                    ? `${row.displayResponsible || 'A definir'} / ${row.displayResponsible2}`
                                    : row.displayResponsible || 'A definir'}
                                </td>
                                <td className="px-2.5 py-1 text-gray-700" style={{ lineHeight: 1.05 }}>{row.displayLocation || 'Sem local'}</td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-3 rounded-xl px-4 py-3 text-center" style={{ backgroundColor: '#047857' }}>
            <p className="text-white/90 italic" style={{ fontSize: '0.84rem', lineHeight: 1.2 }}>
              "Portanto, vão e façam discípulos de pessoas de todas as nações... ensinando-as a obedecer a todas as coisas que lhes ordenei."
            </p>
            <p className="mt-0.5 text-white/70" style={{ fontSize: '0.76rem', lineHeight: 1.05 }}>— Mateus 28:19,20</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function MemberSelectModal({
  label,
  currentValue,
  onClose,
  onSave,
  members,
  saving,
  allowRemove = false,
  excludeName = null,
}: {
  label: string;
  currentValue: string;
  onClose: () => void;
  onSave: (value: string) => void;
  members: { id: string; full_name: string }[];
  saving: boolean;
  allowRemove?: boolean;
  excludeName?: string | null;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(currentValue);
  const filteredFixedOptions = FIXED_RESPONSIBLE_OPTIONS.filter(option =>
    option.toLowerCase().includes(search.toLowerCase())
  );

  const filtered = members.filter(member =>
    member.full_name.toLowerCase().includes(search.toLowerCase())
    && member.full_name !== excludeName
  );

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md max-h-[80vh] flex flex-col" style={{ fontFamily: FIELD_SERVICE_FONT_FAMILY }}>
        <div className="p-4 border-b border-gray-100 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-gray-900">Editar Designação</h3>
            <p className="text-gray-500 mt-0.5" style={{ fontSize: MIN_FONT_SIZE }}>{label}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={20} />
          </button>
        </div>
        <div className="p-3 border-b border-gray-100 shrink-0">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Buscar membro..."
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              style={{ fontSize: '0.9rem' }}
              autoFocus
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          <button
            type="button"
            onClick={() => setSelected('')}
            className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors ${selected === '' ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-50 text-gray-700'}`}
            style={{ fontSize: '0.9rem' }}
          >
            A definir
          </button>
          {filteredFixedOptions.map(option => (
            <button
              key={option}
              type="button"
              onClick={() => setSelected(option)}
              className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors ${selected === option ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-50 text-gray-700'}`}
              style={{ fontSize: '0.9rem' }}
            >
              {option}
            </button>
          ))}
          {filtered.map(member => (
            <button
              key={member.id}
              type="button"
              onClick={() => setSelected(member.full_name)}
              className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors ${selected === member.full_name ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-50 text-gray-700'}`}
              style={{ fontSize: '0.9rem' }}
            >
              {member.full_name}
            </button>
          ))}
        </div>
        <div className="p-3 border-t border-gray-100 flex gap-3 justify-end shrink-0">
          {allowRemove && (
            <button
              onClick={() => onSave('')}
              disabled={saving}
              className="mr-auto px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg transition disabled:cursor-not-allowed disabled:opacity-60"
              style={{ fontSize: '0.9rem' }}
            >
              Remover
            </button>
          )}
          <button onClick={onClose} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition" style={{ fontSize: '0.9rem' }}>
            Cancelar
          </button>
          <button
            onClick={() => onSave(selected)}
            disabled={saving}
            className="px-4 py-2 bg-[#1a1a2e] text-white rounded-lg hover:bg-[#16213e] transition disabled:cursor-not-allowed disabled:opacity-60"
            style={{ fontSize: '0.9rem' }}
          >
            {saving ? 'Salvando...' : 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  );
}

function TextEditModal({
  label,
  currentValue,
  onClose,
  onSave,
  saving,
}: {
  label: string;
  currentValue: string;
  onClose: () => void;
  onSave: (value: string) => void;
  saving: boolean;
}) {
  const [value, setValue] = useState(currentValue);

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md flex flex-col" style={{ fontFamily: FIELD_SERVICE_FONT_FAMILY }}>
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-gray-900">Editar</h3>
            <p className="text-gray-500 mt-0.5" style={{ fontSize: MIN_FONT_SIZE }}>{label}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={20} />
          </button>
        </div>
        <div className="p-4">
          <input
            type="text"
            value={value}
            onChange={event => setValue(event.target.value)}
            className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            style={{ fontSize: '0.9rem' }}
            autoFocus
          />
        </div>
        <div className="p-3 border-t border-gray-100 flex gap-3 justify-end">
          <button onClick={onClose} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition" style={{ fontSize: '0.9rem' }}>
            Cancelar
          </button>
          <button
            onClick={() => onSave(value)}
            disabled={saving}
            className="px-4 py-2 bg-[#1a1a2e] text-white rounded-lg hover:bg-[#16213e] transition disabled:cursor-not-allowed disabled:opacity-60"
            style={{ fontSize: '0.9rem' }}
          >
            {saving ? 'Salvando...' : 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  );
}

function GroupSelectModal({
  groups,
  onClose,
  onSave,
  saving,
}: {
  groups: FieldServiceGroupOption[];
  onClose: () => void;
  onSave: (groupName: string) => void;
  saving: boolean;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(groups[0]?.name || '');

  const filtered = groups.filter(group => group.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md max-h-[80vh] flex flex-col" style={{ fontFamily: FIELD_SERVICE_FONT_FAMILY }}>
        <div className="p-4 border-b border-gray-100 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-gray-900">Adicionar Grupo</h3>
            <p className="text-gray-500 mt-0.5" style={{ fontSize: MIN_FONT_SIZE }}>
              Selecione um grupo que ainda não tem linha de domingo neste mês.
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={20} />
          </button>
        </div>
        <div className="p-3 border-b border-gray-100 shrink-0">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Buscar grupo..."
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              style={{ fontSize: '0.9rem' }}
              autoFocus
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {filtered.map(group => (
            <button
              key={group.id}
              type="button"
              onClick={() => setSelected(group.name)}
              className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors ${selected === group.name ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-50 text-gray-700'}`}
              style={{ fontSize: '0.9rem' }}
            >
              {group.name}
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="px-3 py-4 text-gray-500" style={{ fontSize: MIN_FONT_SIZE }}>
              Nenhum grupo disponível.
            </p>
          )}
        </div>
        <div className="p-3 border-t border-gray-100 flex gap-3 justify-end shrink-0">
          <button onClick={onClose} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition" style={{ fontSize: '0.9rem' }}>
            Cancelar
          </button>
          <button
            onClick={() => {
              if (!selected) {
                toast.error('Selecione um grupo.');
                return;
              }
              onSave(selected);
            }}
            disabled={saving}
            className="px-4 py-2 bg-[#1a1a2e] text-white rounded-lg hover:bg-[#16213e] transition disabled:cursor-not-allowed disabled:opacity-60"
            style={{ fontSize: '0.9rem' }}
          >
            {saving ? 'Salvando...' : 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  );
}

function SaturdaySelectModal({
  options,
  onClose,
  onSave,
  saving,
}: {
  options: string[];
  onClose: () => void;
  onSave: (weekday: string) => void;
  saving: boolean;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(options[0] || '');

  const filtered = options.filter(option => option.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md max-h-[80vh] flex flex-col" style={{ fontFamily: FIELD_SERVICE_FONT_FAMILY }}>
        <div className="p-4 border-b border-gray-100 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-gray-900">Adicionar Sábado Rural</h3>
            <p className="text-gray-500 mt-0.5" style={{ fontSize: MIN_FONT_SIZE }}>
              Selecione um sábado ainda não usado neste mês.
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={20} />
          </button>
        </div>
        <div className="p-3 border-b border-gray-100 shrink-0">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Buscar sábado..."
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              style={{ fontSize: '0.9rem' }}
              autoFocus
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {filtered.map(option => (
            <button
              key={option}
              type="button"
              onClick={() => setSelected(option)}
              className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors ${selected === option ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-50 text-gray-700'}`}
              style={{ fontSize: '0.9rem' }}
            >
              {option}
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="px-3 py-4 text-gray-500" style={{ fontSize: MIN_FONT_SIZE }}>
              Nenhum sábado disponível.
            </p>
          )}
        </div>
        <div className="p-3 border-t border-gray-100 flex gap-3 justify-end shrink-0">
          <button onClick={onClose} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition" style={{ fontSize: '0.9rem' }}>
            Cancelar
          </button>
          <button
            onClick={() => {
              if (!selected) {
                toast.error('Selecione um sábado.');
                return;
              }
              onSave(selected);
            }}
            disabled={saving}
            className="px-4 py-2 bg-[#1a1a2e] text-white rounded-lg hover:bg-[#16213e] transition disabled:cursor-not-allowed disabled:opacity-60"
            style={{ fontSize: '0.9rem' }}
          >
            {saving ? 'Salvando...' : 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  );
}
