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
