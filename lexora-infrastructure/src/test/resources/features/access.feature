Feature: Access
  Each screen of the office needs its grant, as in the legacy application; every refusal is a problem with a code
  the web application translates.

  Scenario: A wrong password is refused
    When someone calls the API as "tester" with the password "wrong"
    Then the call is refused as unauthenticated

  Scenario: A user without the grant cannot list the folders
    When someone calls the API as "reader" with the password "secret"
    Then the call is refused with the code "FORBIDDEN"
    But "reader" can still see who they are, without any grant
