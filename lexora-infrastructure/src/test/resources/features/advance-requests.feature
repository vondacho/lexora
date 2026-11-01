Feature: Advance requests
  Before the work is done, the office asks its clients for a provision. The advances received pay the request;
  they are deducted on the next invoice.

  Background:
    Given a folder "Martin" with the client Luc Martin

  Scenario: A request is paid by the advances received, within one franc
    Given the office requested a provision of CHF 1000.00 from Luc Martin
    Then the request is among the open requests
    When Luc Martin pays CHF 999.50 on the request
    Then the request is paid
    And the request is among the paid requests
    And the request is no longer among the open requests

  Scenario: A request is settled at a date without full payment, then reopened
    Given the office requested a provision of CHF 500.00 from Luc Martin
    And Luc Martin paid CHF 200.00 on the request
    When the office settles the request on 2026-06-30
    Then the request is paid on 2026-06-30
    When the office reopens the request
    Then the request is among the open requests
