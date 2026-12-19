# Serveurs Minecraft à la demande sur AWS

## Pourquoi ce projet ?

J’ai développé ce projet pour permettre à ma communauté Discord de lancer des **serveurs Minecraft temporaires à la demande**, sans avoir à louer ni à configurer de serveur.

Basé sur [le projet de Kevin Monvoisin](https://github.com/Synchroneyes/gameserver-discord-aws-mc), ce fork intègre une refonte du bot Discord et un système de **tickets** adapté à la taille des groupes de joueurs.

## Comment ça marche ?

Avec `/create-host`, le joueur choisit le type de serveur et le nombre de participants. Cette action consomme un ticket, déploie le serveur sur AWS et communique l'adresse dans un salon privé.

Les tickets sont distribués via `/tickets` en deux formats, **Mini** (moins de 12 joueurs) et **Max** (plus de 12 joueurs).

Le serveur s’arrête automatiquement lorsque la durée maximale est atteinte ou que le nombre de joueurs reste insuffisant.

![Architecture du projet](media/architecture.png)

## Prérequis

Vous devez disposer d’un compte AWS avec AWS CLI configuré, de Python 3, de Terraform, de Docker avec Compose et d’une base MySQL.

> **Note**  
> Les frais d’hébergement sont facturés au titulaire du compte AWS.
>Une partie de 2 heures est facturée en moyenne 0,48€ selon les stacks AWS utilisées. 

Créez une application Discord dédiée, invitez le bot sur votre serveur et activez **Message Content**. Accordez-lui les permissions nécessaires pour gérer les salons et publier les annonces.

Pour récupérer les identifiants des salons et des rôles, activez le **mode développeur** dans les paramètres avancés de Discord, puis faites un clic droit sur l’élément concerné et copiez son identifiant.

## Déploiement

<details>
<summary>Configurer le serveur Minecraft, déployer sur AWS et lancer le bot</summary>

### 1. Initialisation du projet

Depuis la racine du dépôt, initialisez le projet et lancez la configuration.

```bash
python3 Make.py init
python3 Make.py configure
```

### 2. Configuration du serveur Minecraft

Préparez votre template dans `docker/server/` avec un `server.jar` compatible Java 8, vos plugins et vos fichiers de configuration.

Ajoutez `eula=true` dans `eula.txt`. Si vous fournissez votre propre `server.properties`, activez `enable-query=true` sur le port `25565`.

Pour une version plus récente de Java, adaptez l’image Docker et les options JVM de `docker/scripts/init.sh`.

### 3. Déploiement de l’infrastructure AWS

Déployez l’infrastructure et construisez l’image du serveur.

```bash
python3 Make.py terraform_init
python3 Make.py deploy
python3 Make.py build_gameserver
```

### 4. Configuration du bot Discord

Complétez `bot/.env` à partir de `bot/.env.example` avec les paramètres Discord, MySQL, la région AWS, le cluster et la version de Minecraft.

Depuis `infrastructure/`, récupérez les sorties Terraform et renseignez les variables d’environnement correspondantes.

| Sortie Terraform | Variable d’environnement |
| --- | --- |
| `AWS_ACCESS_KEY` | `AWS_ACCESS_KEY_ID` |
| `AWS_SECRET_ACCESS_KEY` | `AWS_SECRET_ACCESS_KEY_ID` |

### 5. Configuration de la base MySQL

<details>
<summary>Créer la table des tickets si elle n’existe pas encore</summary>

```sql
CREATE TABLE users (
    discord_id VARCHAR(20) PRIMARY KEY,
    ticket_min INT UNSIGNED NOT NULL DEFAULT 0,
    ticket_max INT UNSIGNED NOT NULL DEFAULT 0
);
```

</details>

### 6. Lancement du bot

Depuis la racine du dépôt, enregistrez les commandes Discord et démarrez le bot.

```bash
cd bot
docker compose run --build --rm minecraft_bot npm run deploy-commands
docker compose up -d
```

</details>

## Technologies

| Technologie | Utilisation |
| --- | --- |
| **Node.js / discord.js** | Développement du bot Discord |
| **Docker** | Conteneurisation des serveurs Minecraft |
| **AWS ECS Fargate** | Exécution des serveurs à la demande |
| **DynamoDB** | Stockage des informations des serveurs |
| **MySQL** | Gestion des tickets utilisateurs |
| **Terraform** | Déploiement automatisé de l’infrastructure AWS |

## Références

Pour comprendre les choix d’architecture du projet, je me suis appuyé sur [l’article de Kevin Monvoisin](https://medium.com/@monvoisinkevin/1fb9a943bd38) et de son projet initial.
