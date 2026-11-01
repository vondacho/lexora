Feature: Folders
  A folder holds everything about one case: clients, sessions, invoices, requests, advances, payment slips and its
  own books.

  Scenario: Deleting a folder deletes everything it holds
    Given a folder "À supprimer" with the client Eva Muster
    And a session of 60 minutes at CHF 200.00 an hour
    And the office issued an invoice
    And Eva Muster paid CHF 50.00 on the invoice
    And the office requested a provision of CHF 500.00 from Eva Muster
    And Eva Muster paid an advance of CHF 80.00
    When the office deletes the folder
    Then the folder, its client, its invoice and its request no longer exist
