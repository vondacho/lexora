import { defineParameterType } from '@cucumber/cucumber';
import { actorCalled } from '@serenity-js/core';

/** « Dana » in a step is the actor of that name, with the abilities of the Office cast. */
defineParameterType({
  name: 'actor',
  regexp: /[A-Z][a-z]+/,
  transformer: (name: string) => actorCalled(name),
});
