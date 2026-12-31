[English](README.md) · [Русский](README.ru.md) · [Deutsch](README.de.md) · **Français** · [Українська](README.uk.md)

# Markdown → Rich Message

**Telegram Markdown & Media Converter**

Bot Telegram public qui transforme Markdown en **Telegram Rich Messages**.

Bot : **@tgMdFormatter_bot**

Créé avec **GPT-6.1** · Code source : https://github.com/l3chat/telegram-md-bot

## Fonctions

- Markdown → Telegram Rich Message
- découpage automatique des documents trop longs
- titres, listes, listes de tâches, citations, tableaux, blocs de code, liens et formules
- photos, audio, messages vocaux, vidéo et fichiers dans les Rich Messages
- liaison automatique des médias sans écrire manuellement les liens `tg://...`
- Markdown envoyé comme texte ou fichiers `.md`, `.markdown`, `.txt`
- brouillons temporaires dans Cloudflare Durable Objects
- suppression automatique des brouillons après 24 heures
- interface en anglais, russe, allemand, français et ukrainien

## Utilisation rapide

### Texte seulement

Envoyez Markdown directement :

```md
# Titre

Ceci est **gras** et ceci est *italique*.

- un
- deux
```

Le bot renvoie un Rich Message. Les documents trop longs sont automatiquement découpés à des limites Markdown sûres.

### Texte avec médias

1. Envoyez d’abord photos, audio, vidéo, messages vocaux ou fichiers.
2. Envoyez ensuite le texte Markdown ou un fichier `.md/.txt`.
3. Le bot crée automatiquement les liens Telegram internes.

Exemple :

```md
![](photo.jpg "Légende")
```

Si `photo.jpg` a été envoyé auparavant, il sera placé exactement ici. Les médias non référencés sont ajoutés automatiquement à la fin.

### Si Telegram reformate le texte collé

Pour conserver le Markdown, envoyez un fichier UTF-8 (`.md`, `.markdown` ou `.txt`) sans légende. Telegram peut ouvrir son propre éditeur avant que le bot reçoive le message.

**Projet pour rich-v2.3.** La priorité est un [éditeur de source Markdown dans une Mini App Telegram](docs/MARKDOWN_EDITOR.ru.md). Il permettrait de coller et de modifier le texte, d’importer un fichier et de prévisualiser le résultat avant l’envoi. Cet éditeur n’est pas encore disponible.

## Commandes

- `/help` — aide
- `/test` — afficher la page de test localisée
- `/media` — afficher les médias du brouillon
- `/send` — construire et envoyer le brouillon
- `/clear` — supprimer le brouillon
- `/privacy` — confidentialité
- `/stats` — utilisateurs actifs sur 24 heures, 7 et 30 jours (DAU, WAU, MAU) et total des Rich Messages depuis le début
- `/version` — versions du Worker et du profil
- `/share` — lien à partager

La langue est choisie automatiquement via Telegram `language_code`.

Les statistiques complètes et les commandes `/diagnostics`, `/details`, `/security` et `/syncprofile` sont réservées au propriétaire du bot (`ADMIN_USER_ID`) en privé.

Toutes les cinq minutes, le bot vérifie si le menu privé du propriétaire doit être actualisé. Il comprend les commandes publiques, `/ping` et `/syncprofile`. `/details` compare les dernières 24 h au total, `/diagnostics` indique la file et l’état du bot, `/security` présente les protections et les alertes. Le profil public est mis à jour manuellement.

Le rapport complet de `/stats` indique les chiffres des dernières 24 heures et les totaux cumulés des livraisons, mises à jour distinctes, doublons, médias, ZIP et erreurs. La collecte des données sur 24 heures commence à la mise à niveau.

## Profil Telegram public

Le propriétaire met à jour le profil manuellement avec `/syncprofile` en privé. La synchronisation automatique est désactivée pour respecter les limites de fréquence de Telegram.

- le menu de commandes localisé ;
- le nom du bot ;
- la description courte ;
- la description complète.

Langues : **EN / RU / DE / FR / UK**.

## Confidentialité

`/privacy` affiche l’avis localisé.

```text
https://tg-md-bot.lechat-reg.workers.dev/privacy?lang=fr
```

Fichier séparé : [PRIVACY.fr.md](PRIVACY.fr.md).

## Architecture

```text
Telegram
   ↓ webhook
Cloudflare Worker
   ↓
DraftSession Durable Object
   ↓
Telegram Bot API / sendRichMessage
```

Un Durable Object séparé est utilisé pour chaque paire discussion/utilisateur. Il ne conserve temporairement que le Markdown, les `file_id` Telegram, les noms/alias de fichiers, l’ordre des médias et l’état de l’album. Les médias restent hébergés par Telegram.

Le bot reconnaît les envois répétés de Telegram et ignore les étapes déjà confirmées lors d’une nouvelle tentative après une panne temporaire. Un Durable Object distinct par `update_id` conserve les tentatives et les étapes confirmées pendant 24 heures après la dernière tentative de traitement.

## Limites

Le ZIP peut peser jusqu’à 20 MiB. La limite du fichier texte UTF-8 est de 1 MiB, même dans une archive. Le poids total des médias est limité à 40 MiB par partie.

Le bot utilise environ **30 000 caractères** comme taille cible sûre par Rich Message et découpe les documents plus longs aux frontières structurelles Markdown. Les titres `#` et `##` ne déclenchent plus automatiquement une nouvelle partie ; une coupure avant un titre est privilégiée seulement lorsque la partie courante est déjà largement remplie. Une opération est limitée à **10 Rich Messages**. Cela correspond souvent à environ 300 000 caractères, mais **ce n’est pas une limite stricte en nombre de caractères** : la structure du document peut modifier le nombre de parties. Limite actuelle : **50 médias** par document préparé.

## Démonstration

Exemple manuel complet :

- [RICH_MESSAGE_DEMO.md](RICH_MESSAGE_DEMO.md)

Dans le bot :

```text
/test
```

## Développement et déploiement

```bash
npm ci
npm test
npx wrangler deploy
```

### Secrets Cloudflare obligatoires

- `BOT_TOKEN`
- `WEBHOOK_SECRET` — obligatoire et identique à `secret_token` dans `setWebhook`

Indiquez l’identifiant Telegram numérique du propriétaire dans `ADMIN_USER_ID`. Les alertes sont désactivées par défaut. Activez `MONITOR_ALERTS=true` pour recevoir les avis d’incident et de rétablissement en privé. Si `ADMIN_CHAT_ID` est défini, il doit correspondre à `ADMIN_USER_ID`.

Les points d’accès publics `/health/webhook` et `/health/telegram` renvoient uniquement le statut `ok`. Le propriétaire obtient les détails en privé avec `/diagnostics` et `/security`.

### Réponse à `GET /health`

```text
tg-md-bot: OK rich-v2.2.1
```

## Statut

Développement actif.

**Rich Messages + Durable Objects + liaison automatique des médias + 5 langues.**


## Envoi vers un sujet et paquets ZIP

Après création d'un Rich Message :

- **📤 Envoyer dans un autre chat** — sélectionner directement un chat ;
- **📌 Envoyer dans un sujet** — copier la commande inline, ouvrir le sujet cible et la coller. Touchez le résultat pour envoyer le message.

Le bot accepte aussi un **ZIP en entrée**. Placez dans l'archive un fichier principal `.md`, `.markdown` ou `.txt` ainsi que les images/médias auxquels il fait référence. Le bot décompresse le ZIP en mémoire et construit directement le Rich Message.

Les noms privilégiés du document principal sont `document.md`, `document.markdown`, `README.md` et `document.txt`.

Le traitement refuse les chemins dangereux, les archives chiffrées, un nombre excessif de fichiers, une taille décompressée trop importante et les taux de compression suspects. Le bot décompresse le ZIP en mémoire et ne conserve pas l’archive dans les Durable Objects. Pour le partage en mode inline, il conserve pendant 24 heures le message préparé avec son texte, les références aux fichiers et un hachage de l’identifiant de l’expéditeur.
