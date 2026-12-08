import {createFormHookContexts} from '@tanstack/react-form';
import {createContext} from 'react';

/**
 * The package's only pair of form contexts. `createAppForm` hands them to
 * `createFormHook`, and every field reads them, so a consumer never creates a second pair.
 */
export const {fieldContext, formContext, useFieldContext, useFormContext} = createFormHookContexts();

/**
 * How a picker tells `ControlledField` what the value it is about to write stands for: `true`
 * when it writes null for an entry it cannot hold yet (a half-typed date, or one the picker
 * rejects), `false` otherwise. Called just before each write. Inside a form nothing listens.
 */
export const draftContext = createContext<(isDraft: boolean) => void>(() => {});
