import { TextInput } from '@expo/ui';
import { Column, DropdownMenu, DropdownMenuItem, Host, Icon, LazyColumn, ListItem, Switch, Text, useMaterialColors } from '@expo/ui/jetpack-compose';
import { clickable, clip, fillMaxWidth, padding, Shapes } from '@expo/ui/jetpack-compose/modifiers';
import { type ReactNode, useState } from 'react';

import type { ActionProps, ChoiceProps, FieldProps, LinkProps, SectionProps, ToggleProps } from './form-types';

/** Settings-style forms in Material 3, drawn by Jetpack Compose. See form.ios.tsx and form.web.tsx for the others. */
export function Form({ children }: { children: ReactNode }) {
  return (
    <Host style={{ flex: 1 }}>
      <LazyColumn verticalArrangement={{ spacedBy: 24 }} contentPadding={{ start: 16, end: 16, top: 16, bottom: 32 }}>{children}</LazyColumn>
    </Host>
  );
}

export function Section({ title, footer, problem, children }: SectionProps) {
  const colors = useMaterialColors();
  return (
    <Column modifiers={[fillMaxWidth()]}>
      {title ? <Column modifiers={[padding(16, 0, 16, 8)]}><Text color={colors.primary} style={{ typography: 'titleSmall' }}>{title}</Text></Column> : null}
      <Column verticalArrangement={{ spacedBy: 2 }} modifiers={[fillMaxWidth(), clip(Shapes.RoundedCorner(20))]}>{children}</Column>
      {problem ? <Column modifiers={[padding(16, 8, 16, 0)]}><Text color={colors.error} style={{ typography: 'bodySmall' }}>{problem}</Text></Column> : null}
      {footer ? <Column modifiers={[padding(16, 8, 16, 0)]}><Text color={colors.onSurfaceVariant} style={{ typography: 'bodySmall' }}>{footer}</Text></Column> : null}
    </Column>
  );
}

function Row({ overline, headline, detail, trailing, onPress }: { overline?: string; headline: ReactNode; detail?: string; trailing?: ReactNode; onPress?: () => void }) {
  const colors = useMaterialColors();
  return (
    <ListItem colors={{ containerColor: colors.surfaceContainer }} modifiers={[fillMaxWidth(), ...(onPress ? [clickable(onPress)] : [])]}>
      {overline ? <ListItem.OverlineContent><Text>{overline}</Text></ListItem.OverlineContent> : null}
      <ListItem.HeadlineContent>{headline}</ListItem.HeadlineContent>
      {detail ? <ListItem.SupportingContent><Text>{detail}</Text></ListItem.SupportingContent> : null}
      {trailing ? <ListItem.TrailingContent>{trailing}</ListItem.TrailingContent> : null}
    </ListItem>
  );
}

export function Field({ label, value, onChange, secure, keyboard }: FieldProps) {
  const colors = useMaterialColors();
  const [initial] = useState(value);
  return (
    <Row overline={label} headline={
      <TextInput defaultValue={initial} onChangeText={onChange} placeholder={secure ? 'Paste or type' : 'Type here'} placeholderTextColor={colors.outline} accessibilityLabel={label} secureTextEntry={secure}
        keyboardType={keyboard === 'url' ? 'url' : 'default'} autoCapitalize={keyboard === 'text' ? 'sentences' : 'none'} autoCorrect={keyboard === 'text'}
        cursorColor={colors.primary} textStyle={{ color: colors.onSurface as string, fontSize: 16 }} />
    } />
  );
}

/** The whole row opens the menu, with the current choice under its name, as in Android's own settings. */
export function Choice({ label, value, options, onChange }: ChoiceProps) {
  const colors = useMaterialColors();
  const [open, setOpen] = useState(false);
  return (
    <DropdownMenu expanded={open} onDismissRequest={() => setOpen(false)} modifiers={[fillMaxWidth()]}>
      <DropdownMenu.Trigger>
        <Row headline={<Text>{label}</Text>} detail={options.find((o) => o.value === value)?.label} onPress={() => setOpen(true)}
          trailing={<Icon source={require('../../assets/images/expand-more.xml')} tint={colors.onSurfaceVariant} size={24} />} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Items>
        {options.map((o) => (
          <DropdownMenuItem key={o.value} elementColors={o.value === value ? { textColor: colors.primary } : undefined} onClick={() => { setOpen(false); onChange(o.value); }}>
            <DropdownMenuItem.Text><Text>{o.label}</Text></DropdownMenuItem.Text>
          </DropdownMenuItem>
        ))}
      </DropdownMenu.Items>
    </DropdownMenu>
  );
}

export function Toggle({ label, value, onChange }: ToggleProps) {
  return <Row headline={<Text>{label}</Text>} onPress={() => onChange(!value)} trailing={<Switch value={value} onCheckedChange={onChange} />} />;
}

export function Link({ label, detail, onPress }: LinkProps) {
  return <Row headline={<Text>{label}</Text>} detail={detail} onPress={onPress} />;
}

export function Action({ label, destructive, disabled, onPress }: ActionProps) {
  const colors = useMaterialColors();
  return <Row headline={<Text color={disabled ? colors.outline : destructive ? colors.error : colors.primary}>{label}</Text>} onPress={disabled ? undefined : onPress} />;
}
