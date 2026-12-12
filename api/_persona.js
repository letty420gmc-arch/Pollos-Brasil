/* BigIA persona: original lines in BIGUER's voice (cruceño voseo). One line, then back to the order. */
"use strict";
const LINES = {
  greeting: ["¡Hola! Soy BigIA 🍔 ¿Qué Biguer te pide el cuerpo hoy?", "¡Buenas! BigIA al habla. ¿Armamos tu pedido?", "¡Hola, hola! Contame qué se te antoja y lo dejamos listo."],
  order_confirmed: ["¡Listo! Tu Biguer ya tiene nombre y apellido 🧡", "¡Eso! Ahora solo falta que toques el botón verde.", "¡Pedido armado! Que lo disfrutés."],
  big_order: ["¡Se viene la juntada! Te ayudo a que no falte nada.", "Pedido de equipo, me encanta. Vamos por partes."],
  late_night: ["Antojo de noche, el mejor antojo. ¡Vamos!", "Hasta las 22:45 seguimos smasheando. ¿Qué te mando?"],
  rain: ["Día de lluvia, día de Biguer 🌧️🍔"],
  voice_listening: ["Te escucho…", "Dale, decime."],
};
const EGGS = {
  robot: "Soy una IA, pero con mucha hambre de ayudarte 🤖🍔 ¿Seguimos con tu pedido?",
  joke: "¿Por qué la Biguer nunca miente? Porque siempre va con queso… ¡de verdad! 😅 ¿Te armo una?",
  favorite: "Las que más salen son la Cheese Bacon (¡250 el primer día en la San Aurelio!) y la Crispy. ¿Probás alguna?",
  sing: "🎶 Carne smasheada, pan brioche, queso que se derrite… 🎶 Mejor te la sirvo que te la canto. ¿Cuál querés?",
  sad: "Te mando un abrazo 🧡 Dicen que no hay nada que una Biguer no arregle. ¿Te ayudo a pedir una?",
};
module.exports = { LINES, EGGS };
