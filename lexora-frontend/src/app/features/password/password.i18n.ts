export const passwordFr = {
  sub: 'Vos autres sessions ouvertes prendront fin.',
  username: 'Nom d’utilisateur',
  current: 'Mot de passe actuel',
  next: 'Nouveau mot de passe',
  repeat: 'Nouveau mot de passe, encore une fois',
  hint: (min: number) => `${min} caractères au moins ; quelques mots sans lien se retiennent bien`,
  different: 'Les deux nouveaux mots de passe diffèrent.',
  submit: 'Changer le mot de passe',
  changed: 'Votre mot de passe est changé.',
};

export const passwordEn: typeof passwordFr = {
  sub: 'Your other open sessions will end.',
  username: 'User name',
  current: 'Current password',
  next: 'New password',
  repeat: 'New password, once more',
  hint: (min: number) => `at least ${min} characters; a few unrelated words are easy to remember`,
  different: 'The two new passwords differ.',
  submit: 'Change the password',
  changed: 'Your password is changed.',
};
