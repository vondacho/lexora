Feature: VAT payments
  The office pays the VAT owed on what it received, at the net tax rate. A VAT payment keeps the figures of its
  period and is booked as a paid office expense; periods cannot overlap.

  Scenario: A VAT payment keeps the figures of its period and is booked as an expense
    Given a folder "TVA" with the client Eva Tva
    And Eva Tva paid an advance of CHF 1000.00 on 2023-02-10
    Then the income from 2023-01-01 to 2023-06-30 is CHF 1000.00 with CHF 59.00 of VAT due
    When the office records the VAT of 2023-01-01 to 2023-06-30 paid on 2023-08-25
    Then the VAT payment is CHF 59.00 on a revenue of CHF 1000.00 at 5.9 %
    And it is booked as an expense of CHF 59.00 to "Administration fédérale des contributions" paid on 2023-08-25
    And that expense can neither be changed nor deleted
    When the office records the VAT of 2023-06-01 to 2023-12-31 paid on 2024-02-20
    Then it is refused because the period overlaps the one from 2023-01-01 to 2023-06-30
    When the office deletes the VAT payment
    Then its expense is gone too
