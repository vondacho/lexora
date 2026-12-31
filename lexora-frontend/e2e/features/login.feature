Feature: Logging in
  The office logs in with its user name and password; the browser then keeps a short-lived token, never the password.
  Logging out ends the session on the server.

  Scenario: A wrong password is refused with a message
    When Dana logs in as "demo" with the password "not the password"
    Then Dana sees the error "Nom d’utilisateur ou mot de passe incorrect."
    And Dana is on "/connexion"

  Scenario: A page asked before logging in opens after the login
    When Dana opens "/debiteurs" without being logged in
    Then Dana is on "/connexion"
    When Dana logs in as "demo" with the password "demo"
    Then Dana is on "/debiteurs"

  Scenario: The browser keeps a token, never the password, and a reload keeps the session
    Given Dana is logged in
    Then the browser keeps a token but no password
    When Dana reloads the page
    Then Dana is on "/a-traiter"
    And Dana can log out

  Scenario: Logging out ends the session on the server
    Given Dana is logged in
    And Dana notes her session token
    When Dana logs out
    Then the server refuses the noted token

  Scenario: A user changes their own password
    Given Dana has a colleague "lea" with the password "first long password"
    When Dana logs in as "lea" with the password "first long password"
    And Dana changes her password from "not the password" to "second long password"
    Then Dana sees the error "Le mot de passe actuel est incorrect."
    When Dana changes her password from "first long password" to "second long password"
    Then Dana is told "Votre mot de passe est changé."
    When Dana logs out
    And Dana logs in as "lea" with the password "second long password"
    Then Dana is on "/a-traiter"

  Scenario: A user protects their account with a second factor
    Given Dana has a colleague "max" with the password "first long password"
    When Dana logs in as "max" with the password "first long password"
    And Dana sets up her authenticator app with the password "first long password"
    And Dana logs out
    And Dana logs in as "max" with the password "first long password"
    Then Dana is asked for the code of her app
    When Dana gives the code "000"
    Then Dana sees the error "Ce code est incorrect ou déjà utilisé. Attendez le suivant et réessayez."
    When Dana gives a recovery code
    Then Dana is on "/a-traiter"
