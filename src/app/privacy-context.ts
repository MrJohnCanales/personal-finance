import { createContext, useContext } from 'react'

export const PrivacyContext = createContext({ hidden: false, toggle: () => {} })
export const usePrivacy = () => useContext(PrivacyContext)
