import { porto } from 'porto/wagmi'
import { http, createConfig, createStorage } from 'wagmi'
import { injected } from 'wagmi/connectors'
import { base } from 'wagmi/chains'

export const wagmiConfig = createConfig({
  chains: [base],
  connectors: [porto(), injected()],
  storage: createStorage({ storage: localStorage }),
  transports: {
    [base.id]: http(),
  },
  // Attempt to reconnect to the last-used connector automatically
  ssr: false,
})
