# Portefeuille Aegis

[中文](README.md) · [English](README.en.md) · [Français](README.fr.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [العربية](README.ar.md)

Le portefeuille Aegis est l'application Android et l'extension de navigateur de la chaîne Aegis. Il gère les actifs publics et fournit aussi un compte privé : après avoir déposé des AEG dans le solde privé, vous pouvez envoyer un montant vers une adresse privée ou une adresse publique.

La chaîne, les contrats et les preuves de confidentialité sont sur <https://github.com/simonaeg/AEG>. La documentation publique est sur <https://www.aegscan.com/docs/>.

## Confidentialité

Ouvrez **Compte privé** dans le portefeuille et saisissez le mot de passe du portefeuille. La page affiche l'adresse privée et le solde privé.

- **Dépôt** : déplacez des AEG du compte public vers votre propre solde privé.
- **Envoi** : saisissez l'adresse privée ou l'adresse publique du destinataire, ainsi que le montant. Le montant peut être inférieur au solde privé actuel. Le reste revient sur votre propre solde privé.
- **Actualiser le solde** : le portefeuille parcourt le pool privé. Les soldes du réseau de test et du réseau principal sont séparés.

Les preuves sont générées sur cet appareil, puis envoyées au pool privé. Les clés de consultation et de dépense sont masquées par défaut. Seule l'adresse privée est communiquée.

| Réseau | Réseau dans le portefeuille | Pool privé |
| --- | --- | --- |
| Test | Aegis Testnet | `0x375A96D51BA7e96628fF052c0b14a207806F93cd` |
| Principal | Aegis Mainnet | `0x2206632CE9899B9D85deDf4fD08033E0a7F6fD99` |

Étapes : <https://www.aegscan.com/docs/#privacy>

**Envoyer un actif**, dans Actifs, accepte uniquement une adresse publique qui commence par `0x`. Les transferts vers une adresse privée se font sur la page Compte privé.

## Autres fonctions

- Une même phrase mnémonique peut créer des comptes ETH, BTC, Solana et AEG.
- Réseaux pris en charge : Aegis Mainnet, Aegis Testnet, Ethereum, BSC, Optimism, Arbitrum, Polygon, Avalanche, Solana, Bitcoin et Sui.
- Échange, liquidité, carnet d'ordres Aegis, NFT, et achat et vente en monnaie fiduciaire.
- Langues de l'interface : 中文, English, Français, 日本語, 한국어, Deutsch, العربية.

## Exécution locale

```bash
npm install
npm run dev
```

Build de production :

```bash
npm run build
```

- Android : exécutez `npm run build`, puis `npx cap sync android`, puis `gradlew assembleRelease` dans le dossier `android`. Voir [docs/BUILD_ANDROID_AND_EXTENSION.md](docs/BUILD_ANDROID_AND_EXTENSION.md).
- Extension de navigateur : après le build, chargez le dossier `extension`. L'extension injecte `window.ethereum` dans les pages.

## Participer

```bash
git clone https://github.com/simonaeg/aegis.git
```

La branche par défaut est `appAndroidIos`.

Les problèmes d'interface du portefeuille et d'opérations privées se signalent sur <https://github.com/simonaeg/aegis/issues>. Les preuves de confidentialité, le contrat du pool privé et la vérification par le nœud se signalent sur <https://github.com/simonaeg/AEG/issues>.

Dupliquez le dépôt avant de modifier le code, puis ouvrez une pull request. Ne validez pas de clés privées, de phrases mnémoniques ni de mots de passe de portefeuille.

Contact : <admin@aegscan.com>
