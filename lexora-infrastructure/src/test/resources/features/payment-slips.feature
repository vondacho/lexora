Feature: Payment slips
  A payment slip is registered for the document it was printed with; a scanned reference then finds the debtor and
  the document.

  Scenario: A slip remembers its invoice until the invoice is deleted
    Given a folder "Bulletin" with the client Hans Keller
    And a session of 60 minutes at CHF 200.00 an hour
    And the office issued an invoice
    When the office registers the slip "000000000000000000000000017" for the invoice
    Then looking up "000000000000000000000000017" finds the invoice
    When the office deletes the invoice
    Then the slip is no longer linked to an invoice
