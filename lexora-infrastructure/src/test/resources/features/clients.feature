Feature: Clients
  A folder's clients are the people billed. A client with invoices, requests or payments in the folder is kept: their
  mandate is ended instead. A client entered by mistake can be removed.

  Scenario: A client with a history is kept, one entered by mistake is removed
    Given a folder "Historique" with the client Ida Histo
    And the folder has a second client Idda Histo
    And a session of 60 minutes at CHF 200.00 an hour
    And the office issued an invoice billed to Ida Histo
    When the office removes the client Ida Histo
    Then it is refused because the client has a history
    When the office removes the client Idda Histo
    Then the folder has 1 client
