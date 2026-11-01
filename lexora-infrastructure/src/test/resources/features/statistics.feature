Feature: Statistics
  The statistics of a user cover the folders they handle (their shortcut in « traité par »).

  Scenario: The statistics count the sessions of the folders a user handles
    Given a folder "Statistique" handled by "tst" with a session of 60 minutes at CHF 180.00 an hour on 2024-03-01
    And a folder "Autre" handled by "xyz"
    When the office asks for the statistics of "tester" in 2024
    Then they cover 1 folder, "Statistique", with CHF 180.00 of sessions
    And there are no statistics for the unknown user "nobody"
