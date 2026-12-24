import { Button, Form as SwiftForm, Host, HStack, LabeledContent, Picker, Section as SwiftSection, SecureField, Spacer, Text, TextField, Toggle as SwiftToggle, useNativeState, VStack, Image } from '@expo/ui/swift-ui';
import { autocorrectionDisabled, contentShape, disabled as disabledModifier, font, foregroundStyle, keyboardType, pickerStyle, scrollDismissesKeyboard, shapes, submitLabel, tag, textInputAutocapitalization, tint } from '@expo/ui/swift-ui/modifiers';
import type { ReactNode } from 'react';

import type { ActionProps, ChoiceProps, FieldProps, LinkProps, SectionProps, ToggleProps } from './form-types';

const secondary = foregroundStyle({ type: 'hierarchical', style: 'secondary' });

/** Settings-style forms drawn by SwiftUI, so they pick up Liquid Glass from the system. */
export function Form({ children }: { children: ReactNode }) {
  return <Host style={{ flex: 1 }}><SwiftForm modifiers={[tint('orange'), scrollDismissesKeyboard('interactively')]}>{children}</SwiftForm></Host>;
}

export function Section({ title, footer, problem, children }: SectionProps) {
  return (
    <SwiftSection title={title} footer={footer ? <Text>{footer}</Text> : undefined}>
      {children}
      {problem ? <Text modifiers={[foregroundStyle('red')]}>{problem}</Text> : null}
    </SwiftSection>
  );
}

export function Field({ label, value, onChange, secure, keyboard }: FieldProps) {
  const text = useNativeState(value);
  if (secure) return <SecureField text={text} placeholder={label} onTextChange={onChange} modifiers={[submitLabel('done')]} />;
  return (
    <TextField text={text} placeholder={label} onTextChange={onChange}
      modifiers={[submitLabel('done'), keyboardType(keyboard === 'url' ? 'url' : 'default'), autocorrectionDisabled(keyboard !== 'text'), textInputAutocapitalization(keyboard === 'text' ? 'sentences' : 'never')]} />
  );
}

export function Choice({ label, value, options, onChange }: ChoiceProps) {
  return (
    <Picker label={label} selection={value} onSelectionChange={(v) => onChange(String(v))} modifiers={[pickerStyle('menu')]}>
      {options.map((o) => <Text key={o.value} modifiers={[tag(o.value)]}>{o.label}</Text>)}
    </Picker>
  );
}

export function Toggle({ label, value, onChange }: ToggleProps) {
  return <SwiftToggle label={label} isOn={value} onIsOnChange={onChange} />;
}

export function Link({ label, detail, onPress }: LinkProps) {
  if (!onPress) return <LabeledContent label={label}><Text>{detail ?? ''}</Text></LabeledContent>;
  return (
    <Button onPress={onPress}>
      <HStack modifiers={[contentShape(shapes.rectangle())]}>
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[foregroundStyle({ type: 'hierarchical', style: 'primary' })]}>{label}</Text>
          {detail ? <Text modifiers={[font({ textStyle: 'subheadline' }), secondary]}>{detail}</Text> : null}
        </VStack>
        <Spacer />
        <Image systemName="chevron.right" size={13} modifiers={[foregroundStyle({ type: 'hierarchical', style: 'tertiary' })]} />
      </HStack>
    </Button>
  );
}

export function Action({ label, destructive, disabled, onPress }: ActionProps) {
  return <Button label={label} role={destructive ? 'destructive' : undefined} onPress={onPress} modifiers={disabled ? [disabledModifier(true)] : undefined} />;
}
