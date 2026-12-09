import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', '1234/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
