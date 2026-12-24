import type { ReactNode } from 'react';

export interface SectionProps { title?: string; footer?: string; problem?: string; children: ReactNode }
export interface FieldProps { label: string; value: string; onChange: (text: string) => void; secure?: boolean; keyboard?: 'text' | 'url' | 'plain' }
export interface ChoiceProps { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }
export interface ToggleProps { label: string; value: boolean; onChange: (value: boolean) => void }
export interface LinkProps { label: string; detail?: string; onPress?: () => void }
export interface ActionProps { label: string; destructive?: boolean; disabled?: boolean; onPress: () => void }
