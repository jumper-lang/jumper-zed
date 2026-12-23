// Parse groups and tokens for highlighting. The Java server checks semantics.
module.exports = grammar({
  name: 'jumper',
  extras: $ => [/\s/, $.comment],
  word: $ => $.identifier,
  rules: {
    source_file: $ => repeat($._item),
    _item: $ => choice(
      $.block, $.parentheses, $.array, $.identifier, $.number, $.string,
      $.operator, $.builtin_type, $.keyword, $.literal, $.receiver, '.', ',', ';', ':',
    ),
    block: $ => seq('{', repeat($._item), '}'),
    parentheses: $ => seq('(', repeat($._item), ')'),
    array: $ => seq('[', repeat($._item), ']'),
    identifier: _ => /[\p{L}_][\p{L}\p{Nd}_]*/,
    builtin_type: _ => choice('dyn', 'int', 'long', 'double', 'boolean', 'String', 'void'),
    keyword: _ => choice(
      'class', 'extends', 'static', 'new', 'import', 'return', 'if', 'else',
      'for', 'while', 'do', 'break', 'continue', 'try', 'catch', 'finally',
      'throw', 'switch', 'case', 'default',
    ),
    receiver: _ => choice('this', 'super'),
    literal: _ => choice('true', 'false', 'null'),
    operator: _ => choice(
      '->', '>>>', '>>', '<<', '++', '--', '&&', '||', '==', '!=', '<=', '>=',
      '+=', '-=', '*=', '/=', '%=', '+', '-', '*', '/', '%', '=', '<', '>',
      '!', '&', '|', '^', '?',
    ),
    number: _ => token(choice(
      /0[xX][0-9a-fA-F_]+[lL]?/,
      /[0-9][0-9_]*[lL]?/,
      /[0-9][0-9_]*(\.[0-9][0-9_]*([eE][+-]?[0-9]+)?|[eE][+-]?[0-9]+)[dD]?/,
    )),
    string: $ => choice(
      seq('"', repeat(choice(token.immediate(/[^"\\\r\n]+/), $.escape)), '"'),
      seq("'", repeat(choice(token.immediate(/[^'\\\r\n]+/), $.escape)), "'"),
    ),
    escape: _ => token.immediate(/\\(u[0-9a-fA-F]{4}|.)/),
    comment: _ => token(choice(/\/\/[^\n]*/, /\/\*[^*]*\*+([^/*][^*]*\*+)*\//)),
  },
});
