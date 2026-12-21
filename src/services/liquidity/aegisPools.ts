export interface AegisDeployment {
  pool: string;
  router: string;
  waeg: string;
  usdae: string;
  feeBps: number;
}

export const AEGIS_POOLS: Record<string, AegisDeployment> = {
  AEGIS: {
    pool: '0x08214EB149adf0afC8F8437c4ca3f6A412eaF83D',
    router: '0xfA2d5BbD5d05280A7062cb5a23560C306aCa150a',
    waeg: '0x675a5aEc23154820a4209304871Bb83134CEDA40',
    usdae: '0x6581d1271509AcA5Ff340c3Cf486C0C2f2993ec9',
    feeBps: 1
  },
  AEGIS_MAINNET: {
    pool: '0x1C14610F4E65aD9d3e8BEfd5c15a0Fd7851bE2B6',
    router: '0x0d350E0AD5Ec9e42f8D9041814Fa9668c8c0081a',
    waeg: '0xE5ebC5bA8245A3a560a4Ad2448Ee1dc4A93d0f4a',
    usdae: '0x8DccAcBdCb784D72AEC6914DA0cdCa4AEBbDfc47',
    feeBps: 1
  }
};
