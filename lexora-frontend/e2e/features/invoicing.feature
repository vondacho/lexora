Feature: From a new folder to the paid invoice
  The office opens a folder, records a session, invoices it, prints the invoice and records the client's payment;
  the invoice is then among the paid documents.

  Scenario: A folder from opening to the paid invoice
    Given Dana is logged in
    When Dana opens a new folder "E2E Martin" for Anne Martin
    And Dana records a session of 90 minutes as "Séance de médiation"
    Then the folder has the session's amount to invoice
    When Dana issues the invoice
    Then the folder has "0.00" to invoice
    And the clients owe the invoiced amount
    When Dana prints the invoice
    Then the server answered with a PDF
    When Dana records a cash payment of the invoiced amount from Anne Martin
    Then the clients owe "0.00"
    When Dana looks at the paid documents
    Then the invoice is listed for the folder
    When Dana opens the invoice from the paid documents
    Then the invoice is shown in its folder

  Scenario: A session at a rate typed by hand
    Given Dana is logged in
    When Dana opens a new folder "E2E Tarif" for Paul Rochat
    And Dana sets the hourly rate to 180
    And Dana records a session of 90 minutes as "Correspondance"
    Then the folder has "270.00" to invoice

  Scenario: The letter adapted in the preview
    Given Dana is logged in
    When Dana opens a new folder "E2E Apercu" for Paul Rochat
    And Dana records a session of 60 minutes as "Consultation"
    And Dana issues the invoice
    And Dana previews the invoice
    Then the preview shows "200.00" in the honoraries
    When Dana prints it with the letter "Merci de votre confiance."
    Then the server answered with a PDF
    And the PDF was asked with the letter "Merci de votre confiance."

  Scenario: An activity with its expenses
    Given Dana is logged in
    When Dana opens a new folder "E2E Frais" for Paul Rochat
    And Dana sets the expenses to "12.50"
    And Dana records a session of 60 minutes as "Consultation"
    Then the folder has "212.50" to invoice

  Scenario Outline: The rate follows the type of the entry: <wording>
    Given Dana is logged in
    When Dana opens a new folder "E2E Tarif" for Paul Rochat
    And Dana records a session of 60 minutes as "<wording>"
    Then the folder has "<amount>" to invoice

    Examples:
      | wording                 | amount |
      | Consultation            | 200.00 |
      | Entretien avec l'avocat | 150.00 |
      | Correspondance          | 150.00 |
      | Timbres                 | 150.00 |
