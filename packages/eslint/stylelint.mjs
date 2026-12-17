import dianwoStylelintPlugin from './stylelint-plugin.mjs'

export default {
  plugins: [dianwoStylelintPlugin],
  overrides: [
    {
      files: ['**/*.less'],
      customSyntax: 'postcss-less',
    },
  ],
  rules: {
    'dianwo/font-weight-keywords': true,
    'dianwo/rem-step': true,
    'dianwo/px-size': true,
  },
}
