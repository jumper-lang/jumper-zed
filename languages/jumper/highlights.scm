(comment) @comment
(string) @string
(escape) @string.escape
(number) @number
(keyword) @keyword
(builtin_type) @type.builtin
(receiver) @variable.special
(literal) @constant.builtin
(operator) @operator
["." "," ";" ":"] @punctuation.delimiter
["(" ")" "[" "]" "{" "}"] @punctuation.bracket

(identifier) @variable
((identifier) @constant (#match? @constant "^[A-Z][A-Z0-9_]+$"))
((identifier) @type (#match? @type "^([A-Z]$|[A-Z].*[a-z])"))
("." . (identifier) @property)
(block "{" . (identifier) @property . ":")
(block "," . (identifier) @property . ":")
((identifier) @function . (parentheses))
("." . (identifier) @function.method . (parentheses))
((keyword) @_kw . (identifier) @type
 (#any-of? @_kw "class" "extends" "new"))
