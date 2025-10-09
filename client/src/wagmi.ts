import { http, createConfig, createStorage } from 'wagmi'
import { base } from 'wagmi/chains'
import { baseAccount } from 'wagmi/connectors'

export const wagmiConfig = createConfig({
  chains: [base],
  connectors: [
    baseAccount({ appName: 'Scion' }),
  ],
  storage: createStorage({ storage: localStorage }),
  transports: {
    [base.id]: http(),
  },
  // Attempt to reconnect to the last-used connector automatically
  ssr: false,
})
