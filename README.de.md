# Aegis-Wallet

[中文](README.md) · [English](README.en.md) · [Français](README.fr.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [العربية](README.ar.md)

Die Aegis-Wallet ist die Android-App und Browser-Erweiterung der Aegis-Chain. Sie verwaltet öffentliche Vermögenswerte und bietet außerdem ein Datenschutzkonto: Nachdem Sie AEG auf das Datenschutzguthaben eingezahlt haben, können Sie einen Betrag an eine Datenschutzadresse oder eine öffentliche Adresse senden.

Chain, Verträge und Datenschutznachweise liegen unter <https://github.com/simonaeg/AEG>. Die öffentliche Dokumentation liegt unter <https://www.aegscan.com/docs/>.

## Datenschutz

Öffnen Sie in der Wallet **Datenschutzkonto** und geben Sie das Wallet-Passwort ein. Die Seite zeigt die Datenschutzadresse und das Datenschutzguthaben.

- **Einzahlen**: AEG vom öffentlichen Konto auf das eigene Datenschutzguthaben verschieben.
- **Senden**: Datenschutzadresse oder öffentliche Adresse des Empfängers und den Betrag eingeben. Der Betrag darf kleiner sein als das aktuelle Datenschutzguthaben. Der Rest geht zurück auf das eigene Datenschutzguthaben.
- **Guthaben aktualisieren**: Die Wallet durchsucht den Datenschutz-Pool. Guthaben von Testnetz und Hauptnetz sind getrennt.

Nachweise werden auf diesem Gerät erzeugt und danach an den Datenschutz-Pool gesendet. Ansichtsschlüssel und Ausgabeschlüssel sind standardmäßig ausgeblendet. Nach außen wird nur die Datenschutzadresse weitergegeben.

| Netz | Netz in der Wallet | Datenschutz-Pool |
| --- | --- | --- |
| Testnetz | Aegis Testnet | `0x375A96D51BA7e96628fF052c0b14a207806F93cd` |
| Hauptnetz | Aegis Mainnet | `0x2206632CE9899B9D85deDf4fD08033E0a7F6fD99` |

Schritte: <https://www.aegscan.com/docs/#privacy>

**Vermögenswert senden** unter Vermögenswerte akzeptiert nur eine öffentliche Adresse, die mit `0x` beginnt. Überweisungen an eine Datenschutzadresse erfolgen auf der Seite Datenschutzkonto.

## Weitere Funktionen

- Eine Mnemonic kann ETH-, BTC-, Solana- und AEG-Konten erzeugen.
- Unterstützte Netze: Aegis Mainnet, Aegis Testnet, Ethereum, BSC, Optimism, Arbitrum, Polygon, Avalanche, Solana, Bitcoin und Sui.
- Tausch, Liquidität, Aegis-Orderbuch, NFTs sowie Kauf und Verkauf gegen Fiat.
- Oberflächensprachen: 中文, English, Français, 日本語, 한국어, Deutsch, العربية.

## Lokal ausführen

```bash
npm install
npm run dev
```

Produktions-Build:

```bash
npm run build
```

- Android: `npm run build` ausführen, danach `npx cap sync android`, danach im Verzeichnis `android` den Befehl `gradlew assembleRelease`. Siehe [docs/BUILD_ANDROID_AND_EXTENSION.md](docs/BUILD_ANDROID_AND_EXTENSION.md).
- Browser-Erweiterung: Nach dem Build das Verzeichnis `extension` laden. Die Erweiterung fügt Seiten `window.ethereum` hinzu.

## Mitwirken

```bash
git clone https://github.com/simonaeg/aegis.git
```

Der Standardbranch ist `appAndroidIos`.

Probleme der Wallet-Oberfläche und der Datenschutzvorgänge gehören nach <https://github.com/simonaeg/aegis/issues>. Datenschutznachweise, der Vertrag des Datenschutz-Pools und die Prüfung durch den Knoten gehören nach <https://github.com/simonaeg/AEG/issues>.

Forken Sie das Repository, bevor Sie Code ändern, und öffnen Sie danach einen Pull Request. Committen Sie keine privaten Schlüssel, Mnemonics oder Wallet-Passwörter.

Kontakt: <admin@aegscan.com>
