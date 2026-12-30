// Inputs target dough only. Toppings and fillings scale along with the dough.
const Kitchen = (() => {
  function factor(mode, amount, grams, flour, dough) {
    const number = raw => /^\d+(?:[.,]\d+)?$/.test(String(raw).trim())
      ? Number(String(raw).replace(',', '.')) : NaN;
    const n = number(amount);
    const result = {
      batches: n, flour: n / flour, dough: n / dough,
      pieces: Number.isInteger(n) ? n * number(grams) / dough : NaN
    }[mode];
    return result >= .01 && result <= 100 ? result : null;
  }

  const mix = ['Mezcla', 'Combina los ingredientes de la masa salvo las grasas. Integra hasta que no quede harina seca.'];
  const knead = ['Amasa', 'Incorpora la grasa poco a poco. Estira un trocito de masa hasta formar una película fina sin que se rompa.'];
  const rise = ['Primera fermentación', 'Cubre la masa y déjala crecer hasta que casi duplique su volumen.'];
  const proof = ['Deja crecer', 'Cubre las piezas. Espera a que estén esponjosas y la huella de un toque suave regrese lentamente.'];
  const roux = ['Prepara el Tangzhong', 'Calienta solo la harina y la leche de la sección Tangzhong. Remueve hasta que espese y deja enfriar.'];
  const guides = {
    conchas: [mix, knead, rise,
      ['Forma y cubre', 'Bolea porciones iguales. Mezcla los tres ingredientes de la cobertura, aplana discos, cubre los bollos y marca las líneas sin cortar la masa.'],
      proof, ['Hornea', 'Hornea en horno precalentado a 180 °C. Revisa desde los 15 minutos y espera a que la base se dore y la miga esté cocida. Deja enfriar.']],
    roles: [mix, knead, rise,
      ['Rellena y enrolla', 'Estira un rectángulo, unta la mantequilla del relleno y espolvorea azúcar morena y canela. Enrolla y corta porciones iguales.'],
      proof, ['Hornea', 'Precalienta a 180 °C. Revisa desde los 20 minutos. Espera a que el centro quede cocido y la superficie dorada.']],
    donas: [mix, knead, rise,
      ['Forma las donas', 'Extiende la masa y corta los aros. Coloca cada dona sobre un cuadrado de papel para hornear.'],
      proof, ['Fríe', 'Fríe en tandas pequeñas a 170–175 °C. Voltea para dorar ambos lados. Abre la primera para verificar la cocción del centro. Escurre.'],
      ['Glasea', 'Mezcla el azúcar glass con la vainilla. Añade la leche poco a poco hasta lograr la consistencia deseada. Baña las donas y deja secar.']],
    bocadillo: [mix, knead, rise, ['Forma', 'Divide en porciones iguales. Bolea para hamburguesas o forma cilindros para hot dogs.'],
      proof, ['Hornea', 'Precalienta a 180 °C. Revisa a partir de los 15 minutos. Cuando estén dorados y cocidos por dentro, enfría sobre rejilla.']]
  };

  function steps(key, recipe) {
    const items = recipe.steps ? recipe.steps.map(s => [s.title, s.text]) : [...guides[key]];
    if (recipe.sections.some(s => s.technique === 'tangzhong')) {
      items[0] = ['Mezcla', 'Integra el Tangzhong frío con los ingredientes de la masa principal, salvo las grasas. La leche y harina del Tangzhong ya están descontadas.'];
      items.unshift(roux);
    }
    return items;
  }

  function seconds(timer, now = Date.now()) {
    return timer.end ? Math.max(0, Math.ceil((timer.end - now) / 1000)) : timer.left;
  }

  return { factor, steps, seconds };
})();
if (typeof module !== 'undefined') module.exports = Kitchen;
