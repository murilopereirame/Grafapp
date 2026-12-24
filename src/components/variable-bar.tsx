import { useState } from 'react';

import type { DashboardVariable, TimeRange, Variables } from '@/grafana/types';
import { ALL } from '@/grafana/variables';
import { useVariableOptions } from '@/lib/queries';
import { Chip } from '@/ui/basics';
import { SelectSheet } from '@/ui/sheet';

const EDITABLE = new Set(['query', 'custom', 'interval', 'datasource', 'textbox']);

export function VariableChips({ connectionId, definitions, variables, range, onChange }: {
  connectionId: string; definitions: DashboardVariable[]; variables: Variables; range: TimeRange; onChange: (variables: Variables) => void;
}) {
  const [editing, setEditing] = useState<DashboardVariable | null>(null);
  const { data, isLoading } = useVariableOptions(connectionId, editing, variables, definitions, range);
  const shown = definitions.filter((d) => EDITABLE.has(d.type) && d.hide !== 2 && d.hide !== 'hideVariable');

  const text = (d: DashboardVariable) => {
    const values = variables[d.name] ?? [];
    if (values.includes(ALL)) return 'All';
    const names = values.map((v) => {
      const option = d.options?.find((o) => String(o.value) === v);
      if (option) return String(option.text);
      return d.type === 'datasource' && String(d.current?.value) === v ? String(d.current?.text ?? v) : v;
    });
    return names.length > 2 ? `${names.length} selected` : names.join(', ') || 'None';
  };
  return (
    <>
      {shown.map((d) => <Chip key={d.name} label={`${d.label || d.name}: ${text(d)}`} trailing="down" onPress={() => setEditing(d)} />)}
      <SelectSheet title={editing?.label || editing?.name || ''} visible={!!editing} loading={isLoading} options={(data ?? []).map((o) => ({ value: o.value, label: o.text }))}
        selected={editing ? (variables[editing.name] ?? []) : []} multiple={editing?.multi} exclusive={ALL} allowCustom={editing?.type === 'textbox' || editing?.type === 'query'}
        onClose={() => setEditing(null)} onChange={(values) => editing && onChange({ ...variables, [editing.name]: values })} />
    </>
  );
}
