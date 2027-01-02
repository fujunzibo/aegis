# Aegis 지갑

[中文](README.md) · [English](README.en.md) · [Français](README.fr.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [العربية](README.ar.md)

Aegis 지갑은 Aegis 체인의 Android 앱이자 브라우저 확장 프로그램입니다. 공개 자산을 관리하고 프라이버시 계정도 제공합니다. AEG를 프라이버시 잔액에 예치한 뒤, 금액을 지정해 프라이버시 주소 또는 공개 주소로 보낼 수 있습니다.

체인, 컨트랙트, 프라이버시 증명은 <https://github.com/simonaeg/AEG>에 있습니다. 공개 문서는 <https://www.aegscan.com/docs/>에 있습니다.

## 프라이버시 기능

지갑에서 **프라이버시 계정**을 열고 지갑 비밀번호를 입력합니다. 페이지에 프라이버시 주소와 프라이버시 잔액이 표시됩니다.

- **예치**: 공개 계정의 AEG를 자신의 프라이버시 잔액으로 옮깁니다.
- **보내기**: 상대의 프라이버시 주소 또는 공개 주소와 금액을 입력합니다. 금액은 현재 프라이버시 잔액보다 작을 수 있습니다. 남은 금액은 자신의 프라이버시 잔액으로 돌아갑니다.
- **잔액 새로고침**: 지갑이 프라이버시 풀을 스캔합니다. 테스트넷과 메인넷 잔액은 서로 분리되어 있습니다.

증명은 이 기기에서 생성된 뒤 프라이버시 풀로 전송됩니다. 조회 키와 지출 키는 기본적으로 표시되지 않습니다. 외부에는 프라이버시 주소만 제공합니다.

| 네트워크 | 지갑의 네트워크 | 프라이버시 풀 |
| --- | --- | --- |
| 테스트넷 | Aegis 테스트넷 | `0x375A96D51BA7e96628fF052c0b14a207806F93cd` |
| 메인넷 | Aegis 메인넷 | `0x2206632CE9899B9D85deDf4fD08033E0a7F6fD99` |

절차: <https://www.aegscan.com/docs/#privacy>

자산의 **자산 보내기**는 `0x`로 시작하는 공개 주소만 받습니다. 프라이버시 주소로 보내려면 프라이버시 계정 페이지를 사용합니다.

## 기타 기능

- 하나의 니모닉으로 ETH, BTC, Solana, AEG 계정을 만들 수 있습니다.
- 지원 네트워크: Aegis 메인넷, Aegis 테스트넷, Ethereum, BSC, Optimism, Arbitrum, Polygon, Avalanche, Solana, Bitcoin, Sui.
- 교환, 유동성, Aegis 주문장, NFT, 법정화폐 매수와 매도.
- 화면 언어: 中文, English, Français, 日本語, 한국어, Deutsch, العربية.

## 로컬 실행

```bash
npm install
npm run dev
```

프로덕션 빌드:

```bash
npm run build
```

- Android: `npm run build` 후 `npx cap sync android`를 실행하고, `android` 디렉터리에서 `gradlew assembleRelease`를 실행합니다. 자세한 내용은 [docs/BUILD_ANDROID_AND_EXTENSION.md](docs/BUILD_ANDROID_AND_EXTENSION.md)를 참고하세요.
- 브라우저 확장 프로그램: 빌드 후 `extension` 디렉터리를 불러옵니다. 확장 프로그램은 페이지에 `window.ethereum`을 주입합니다.

## 참여

```bash
git clone https://github.com/simonaeg/aegis.git
```

기본 브랜치는 `appAndroidIos`입니다.

지갑 화면과 프라이버시 작업 문제는 <https://github.com/simonaeg/aegis/issues>에 올려 주세요. 프라이버시 증명, 프라이버시 풀 컨트랙트, 노드 검증 문제는 <https://github.com/simonaeg/AEG/issues>에 올려 주세요.

코드를 바꾸기 전에 저장소를 Fork한 다음 Pull Request를 열어 주세요. 개인 키, 니모닉, 지갑 비밀번호는 커밋하지 마세요.

연락처: <admin@aegscan.com>
