import type { ComponentType } from 'react'
import type { CreateKey } from '../auth/permissions'

/** Cada módulo registra aquí su pop-up de creación; el "+" lo abre en el lugar, sin cambiar de sección. */
export type CreateDialog = ComponentType<{ open: boolean; onClose: () => void }>
export const CREATE_DIALOGS: Partial<Record<CreateKey, CreateDialog>> = {}
