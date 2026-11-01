Feature: Navigation
  Every screen of the menu opens without problem, the header search finds folders, and the application speaks
  French or English.

  Background:
    Given Dana is logged in

  Scenario Outline: The screen <path> opens
    When Dana opens "<path>"
    Then the screen is titled "<title>"
    And no problem is shown

    Examples:
      | path              | title                   |
      | /a-traiter        | À traiter               |
      | /dossiers         | Dossiers                |
      | /dossiers/2       | Keller                  |
      | /debiteurs        | Débiteurs & rappels     |
      | /debiteurs/payes  | Documents payés         |
      | /encaissements    | Encaissements bancaires |
      | /depenses         | Dépenses du bureau      |
      | /tva              | Décompte TVA            |
      | /syntheses        | Synthèses               |
      | /modeles          | Modèles de lettres      |
      | /parametres       | Paramètres              |
      | /utilisateurs     | Utilisateurs            |

  Scenario Outline: A folder number that does not exist says so
    When Dana opens "/dossiers/<number>"
    Then the screen is titled "Dossier introuvable"

    Examples:
      | number |
      | 99999  |
      | abc    |

  Scenario: The menu goes from screen to screen without reloading
    Then every link of the menu opens its screen, marked as the current one

  Scenario: The header search finds a folder
    When Dana searches for "Dubois" and picks the first result
    Then the screen is titled "Dubois (tutelle)"

  Scenario: The application switches to English
    When Dana switches to English
    Then Dana can log out with the button "Log out"
