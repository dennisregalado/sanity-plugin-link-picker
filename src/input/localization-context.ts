import {createContext} from 'react'

import type {NormalizedLinkLocalization} from '../localization'

/** The link field's `localization` option, for its reference card. */
export const LocalizationContext = createContext<NormalizedLinkLocalization | undefined>(undefined)
