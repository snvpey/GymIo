# PLAN GLOBAL

Le projet sera développé étape par étape.

Tu dois respecter strictement l'ordre ci-dessous.

À chaque étape :

1. analyser les besoins ;
2. implémenter uniquement le périmètre de l'étape ;
3. écrire les tests nécessaires ;
4. vérifier que le code compile ;
5. vérifier que les migrations fonctionnent ;
6. vérifier que les fonctionnalités existantes ne sont pas cassées ;
7. me présenter un résumé des changements ;
8. attendre ma validation avant de passer à l'étape suivante.

**Ne développe pas plusieurs étapes simultanément sans mon accord.**

---

# ÉTAPE 1 — ARCHITECTURE DU PROJET

## Objectif

Définir l'architecture technique complète avant d'implémenter les fonctionnalités.

## Stack

Backend :

* Java
* Spring Boot
* Spring Security
* Hibernate/JPA
* Liquibase
* REST API

Frontend :

* React
* TypeScript
* architecture mobile-first

Base de données :

* PostgreSQL par défaut

IA future :

* Ollama
* modèle open source

## À produire

Définir :

* architecture backend ;
* architecture frontend ;
* structure des packages ;
* structure des modules ;
* conventions de code ;
* stratégie API REST ;
* stratégie sécurité ;
* stratégie i18n ;
* stratégie de gestion des erreurs ;
* stratégie de tests ;
* stratégie de configuration ;
* stratégie de logs ;
* stratégie de persistence.

Créer également un diagramme logique de l'architecture.

### Important

À cette étape, ne pas développer les fonctionnalités métier.

L'objectif est de valider l'architecture avant de commencer le développement.
