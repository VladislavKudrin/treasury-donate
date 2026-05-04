export const APP_CONFIG = {
  projectName: "Cardano Treasury",
  defaultNetwork: "Mainnet" as const,
  donationAmountAda: "10",
  supportedNetworks: ["Mainnet", "Preprod"] as const,
  koios: {
    Mainnet: {
      url: "https://api.koios.rest/api/v1",
      bearerToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJhZGRyIjoic3Rha2UxdTk3dHY0N3V4ZnJmdzJxcmhydzZrbXd1NG4wa21samc5YXF3angycjVqcWZtbnF4eTQ2Z3QiLCJleHAiOjE4MDk0MjQ2OTYsInRpZXIiOjEsInByb2pJRCI6InRyYXN1cnkifQ.dhIwNhA2gb_uQNRqBBqHx8NP-kGredRyWCnJiySNEWs",
    },
    Preprod: {
      url: "https://preprod.koios.rest/api/v1",
      bearerToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJhZGRyIjoic3Rha2UxdTk3dHY0N3V4ZnJmdzJxcmhydzZrbXd1NG4wa21samc5YXF3angycjVqcWZtbnF4eTQ2Z3QiLCJleHAiOjE4MDk0MjQ2OTYsInRpZXIiOjEsInByb2pJRCI6InRyYXN1cnkifQ.dhIwNhA2gb_uQNRqBBqHx8NP-kGredRyWCnJiySNEWs",
    },
  },
};

export type SupportedNetwork = (typeof APP_CONFIG.supportedNetworks)[number];
