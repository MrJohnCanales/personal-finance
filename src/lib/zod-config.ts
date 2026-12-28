import { z } from 'zod'

// Keep schema validation compatible with a CSP that prohibits dynamic code.
z.config({ jitless: true })
