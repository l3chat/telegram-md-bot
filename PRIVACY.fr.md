# Confidentialité — Telegram Markdown Formatter

**Bot :** @tgMdFormatter_bot

Créé avec **GPT-6.1** · GitHub : https://github.com/l3chat/telegram-md-bot

Le bot traite uniquement le contenu envoyé par l’utilisateur pour créer des Telegram Rich Messages.

## Données pouvant être conservées temporairement

- texte Markdown ;
- valeurs Telegram `file_id` ;
- noms ou alias temporaires de fichiers ;
- ordre des médias ;
- état de l’album / du brouillon.

Les brouillons sont isolés par discussion et utilisateur.

## Durée de conservation

Les brouillons sont supprimés :

- après l’assemblage réussi du Rich Message ; ou
- automatiquement au plus tard 24 heures après la dernière activité.

Les fichiers médias eux-mêmes ne sont **pas copiés dans Durable Objects**. Le bot utilise des références de fichiers hébergés par Telegram.

Le bot décompresse le ZIP en mémoire et ne conserve pas l’archive dans les Durable Objects. Pour le partage en mode inline, il conserve pendant 24 heures le message préparé avec son texte, les références aux fichiers et un hachage de l’identifiant de l’expéditeur.

Pour détecter les doublons, le bot conserve le nombre de tentatives, l’état et les étapes confirmées dans un Durable Object distinct par `update_id` pendant 24 heures après la dernière tentative de traitement.

## Statistiques et surveillance

Les statistiques d’activité utilisent un hachage SHA-256 salé de l’identifiant utilisateur, la dernière activité, le premier démarrage, la première source de trafic et une indication de création d’un Rich Message. Après 30 jours d’inactivité, les entrées sont supprimées à la prochaine activité d’un utilisateur. Les compteurs cumulés persistent sans contenu des messages.

La commande publique `/stats` affiche le nombre d’utilisateurs actifs et le total des Rich Messages. Seul le propriétaire peut consulter les statistiques complètes en privé et y activer les alertes en cas d’incident. Le bot conserve l’identifiant du chat privé du propriétaire pour gérer son menu et le retirer en cas de changement d’accès.

## Utilisation des données

Le contenu envoyé n’est pas utilisé pour la publicité, le profilage ou l’entraînement de modèles.

Les données utilisateur ne sont pas vendues.

Telegram et Cloudflare peuvent traiter des métadonnées techniques de requête, de livraison et d’infrastructure selon leurs propres services et politiques.

## Page publique de confidentialité

https://tg-md-bot.lechat-reg.workers.dev/privacy?lang=fr
