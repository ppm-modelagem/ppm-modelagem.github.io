// "Como usar": the step-by-step guide, opened from the button at the top. Loaded only when asked for.
// Every claim here describes the app as it is. The three languages share one structure (tests/test_guide.mjs checks it); only the words differ.
const GO = ['#examples', '.grid-wrap', '#open', '.ranking|#result', '#use|#result', '.plot|#result', '[data-view="fit"]|#result', '.grid-wrap', '[data-view="calc"]|#result', '[data-view="growth"]|#result', '#dl', '#gen'];
const OPTIONAL = [0, 4, 7, 9, 11];

const pt = {
  title: 'Como usar o PPM', close: 'Fechar', why: 'Por quê?', go: 'Ver na tela', optional: 'opcional',
  lead: 'O PPM ajusta modelos não lineares aos seus dados e indica qual deles os descreve melhor. Siga as etapas na ordem apresentada: cada uma explica o que fazer e o motivo.',
  flow: [['Você informa', 'duas colunas do experimento: x (como idade ou dose) e y (como peso ou resposta).'], ['O PPM calcula', 'o ajuste de 37 modelos de uma só vez e os classifica do melhor para o pior.'], ['Você recebe', 'a curva, a equação, os parâmetros e a análise de crescimento.']],
  end: 'Os cálculos são feitos no navegador e os dados não são enviados. Eles ficam armazenados neste navegador e estarão disponíveis no próximo acesso.',
  phases: [
    ['Informe os dados', [
      ['Conheça o programa com um exemplo', ['Em Abrir um exemplo, selecione um conjunto de dados da planilha original ou um dos exemplos com dados fictícios, feitos para as curvas novas.', 'O resultado é apresentado em seguida. O exemplo substitui os dados que estiverem na tabela.'], 'O exemplo mostra o formato dos dados e o tipo de resultado, antes de você informar os seus.'],
      ['Organize os dados em duas colunas', ['No Excel, coloque x na primeira coluna e y na segunda, com uma observação por linha.', 'Repetições do mesmo x devem ficar em linhas separadas.', 'São necessários pelo menos 5 pontos, com 3 valores diferentes de x. O limite é de 1000 pontos.'], 'Os modelos têm de 2 a 6 parâmetros para estimar. Quanto mais pontos, e mais bem distribuídos ao longo da curva, mais confiável é a estimativa.'],
      ['Cole os dados ou abra um arquivo', ['Clique em Limpar para esvaziar a tabela.', 'Copie as duas colunas do Excel, clique na primeira célula e cole. Também é possível digitar os valores.', 'Se a primeira linha copiada tiver os nomes das colunas, eles passam a identificar os eixos do gráfico. Os nomes também podem ser digitados no alto da tabela.', 'Se preferir, clique em Abrir arquivo Excel ou CSV e escolha a aba e as colunas de x e de y.'], 'O cálculo é refeito a cada alteração. Não é necessário informar valores iniciais para os parâmetros, como exige o Solver do Excel.'],
    ]],
    ['Interprete o resultado', [
      ['Identifique o melhor modelo', ['O título do resultado indica o modelo que melhor descreve os dados.', 'A lista Modelos apresenta a classificação pelo AICc. Quanto menor o AICc, melhor.', 'A coluna Dif. mostra a distância até o primeiro colocado. Abaixo de 2, a diferença é pequena demais para preferir um dos dois.'], 'O AICc considera a qualidade do ajuste e também o número de parâmetros. O R² sozinho não é suficiente, pois tende a favorecer os modelos com mais parâmetros.'],
      ['Selecione os modelos pela finalidade', ['Em Mostrar modelos para, selecione Crescimento, Exigência e dose-resposta, Leite, ovos e curvas com pico ou Degradação, gases e renovação.', 'A opção Somente os da planilha original apresenta a classificação dos 23 modelos da planilha.', 'A diferença de AICc passa a ser calculada entre os modelos do grupo.'], 'Um modelo pode se ajustar bem e não ter sentido para o experimento. Selecionar a finalidade antes de comparar evita escolher uma curva que não pode ser interpretada.'],
      ['Compare as curvas no gráfico', ['Clique em um modelo da lista para ver a curva, a equação e os parâmetros dele.', 'Marque Comparar em até dois modelos para exibi-los com o selecionado.', 'Passe o cursor sobre o gráfico para ler os valores observados e estimados.', 'Abaixo do gráfico, marque Faixa de confiança ou Faixa de predição para ver a incerteza da curva.'], 'Modelos com AICc próximo podem ter curvas diferentes. O conhecimento do experimento ajuda a definir qual delas é a mais adequada.'],
      ['Confira a qualidade do ajuste', ['Em Ajuste, verifique os parâmetros, com o erro-padrão e o intervalo de 95%.', 'Observe o gráfico de Resíduos: os pontos devem estar espalhados ao acaso em torno do zero.', 'Leia os avisos. A palavra Cautela, na lista de modelos, indica um ajuste que exige atenção.'], 'O primeiro modelo da lista é o melhor entre os testados, mas pode não ser adequado. Intervalos muito amplos ou resíduos com padrão definido indicam que os dados não sustentam a curva.'],
      ['Retire um ponto suspeito', ['Clique no número da linha, na tabela de dados, ou no ponto do gráfico. Em Ajuste, o botão Retirar faz o mesmo.', 'O ponto continua na tabela, riscado, e aparece vazado no gráfico. O ajuste é refeito sem ele.', 'Para voltar atrás, clique de novo ou use Incluir todos.'], 'Um erro de digitação ou de medida pode mudar a curva inteira. Retire um ponto somente quando houver um motivo conhecido, e informe isso no trabalho.'],
      ['Calcule valores da curva', ['Clique em Calcular, abaixo da equação.', 'São apresentados o máximo e o mínimo da curva e o x em 95% da resposta. O percentual pode ser alterado, e o cálculo pode ser feito sobre a resposta máxima ou sobre a variação total.', 'Digite valores de x para estimar y, ou valores de y para encontrar x.'], 'São os valores que costumam ir para o trabalho, como a exigência ou a idade em que se atinge um peso. O intervalo de 95% mostra a precisão de cada um.'],
      ['Analise o crescimento', ['Clique em Crescimento, abaixo da equação.', 'São apresentadas a velocidade, a aceleração, as forças e a energia cinética. Quando a curva tem ponto de inflexão, também os pontos e as fases do crescimento.', 'Alguns modelos, como o broken-line, não permitem essa análise. Nesse caso, uma mensagem sugere outros.'], 'A inflexão mostra em que momento o crescimento é mais rápido e a partir de quando ele passa a desacelerar.'],
    ]],
    ['Utilize o resultado', [
      ['Baixe ou compartilhe', ['Clique em Baixar, no alto da página.', 'Selecione o gráfico em PNG ou SVG, a planilha Excel com todos os resultados em abas, a tabela em CSV ou o relatório para imprimir ou salvar em PDF.', 'Copiar link gera um endereço que abre o site com os seus dados.'], 'O gráfico já sai em alta resolução, para artigo. Com o link, outra pessoa confere a mesma análise sem receber arquivos. Como o link contém os dados, envie-o somente a quem pode vê-los.'],
      ['Gere dados de teste', ['Abaixo da tabela, clique em Gerar dados de teste.', 'Selecione o modelo e informe o intervalo de x, o número de pontos e a variação aleatória.', 'Para retornar, clique em Voltar aos dados anteriores.'], 'Com dados criados a partir de um modelo conhecido, é possível verificar se o programa o identifica. É um recurso útil no ensino e no planejamento do número de pontos do experimento.'],
    ]],
  ],
};
const en = {
  title: 'How to use PPM', close: 'Close', why: 'Why?', go: 'Show on the page', optional: 'optional',
  lead: 'PPM fits nonlinear models to your data and indicates which one describes them best. Follow the steps in order: each explains what to do and why.',
  flow: [['You enter', 'two columns from the experiment: x (such as age or dose) and y (such as weight or response).'], ['PPM calculates', 'the fit of 37 models at once and ranks them from best to worst.'], ['You receive', 'the curve, the equation, the parameters and the growth analysis.']],
  end: 'All computing happens in the browser and the data are not sent anywhere. They are stored in this browser and will be available on your next visit.',
  phases: [
    ['Enter the data', [
      ['Explore the program with an example', ['Under Open an example, select a data set from the original workbook or one of the examples with fictitious data, made for the new curves.', 'The result appears next. The example replaces the data in the table.'], 'The example shows the format of the data and the kind of result, before you enter your own.'],
      ['Arrange the data in two columns', ['In Excel, place x in the first column and y in the second, with one observation per row.', 'Replicates of the same x go in separate rows.', 'At least 5 points are needed, with 3 different values of x. The limit is 1000 points.'], 'The models have 2 to 6 parameters to estimate. The more points there are, and the better they are spread along the curve, the more reliable the estimate.'],
      ['Paste the data or open a file', ['Click Clear to empty the table.', 'Copy the two columns from Excel, click the first cell and paste. You can also type the values.', 'If the first copied row has the column names, they become the names of the chart axes. The names can also be typed at the top of the table.', 'If you prefer, click Open an Excel or CSV file and choose the sheet and the columns of x and y.'], 'The calculation runs again at each change. There is no need to enter starting values for the parameters, as Excel Solver requires.'],
    ]],
    ['Interpret the result', [
      ['Identify the best model', ['The title of the result names the model that best describes the data.', 'The Models list shows the ranking by AICc. The lower the AICc, the better.', 'The Diff. column shows the distance to the first model. Below 2, the difference is too small to prefer one of the two.'], 'AICc considers the goodness of fit and also the number of parameters. R² alone is not enough, as it tends to favour models with more parameters.'],
      ['Select the models by purpose', ['Under Show models for, select Growth, Requirement and dose-response, Milk, eggs and curves with a peak, or Degradation, gas and turnover.', 'The option From the original workbook only shows the ranking of the 23 models of the workbook.', 'The AICc difference is then calculated among the models of the group.'], 'A model may fit well and make no sense for the experiment. Selecting the purpose before comparing avoids choosing a curve that cannot be interpreted.'],
      ['Compare the curves on the chart', ['Click a model in the list to see its curve, equation and parameters.', 'Tick Compare for up to two models to display them with the selected one.', 'Move the pointer over the chart to read the observed and estimated values.', 'Below the chart, tick Confidence band or Prediction band to see the uncertainty of the curve.'], 'Models with a similar AICc may have different curves. Knowledge of the experiment helps to decide which one is the most suitable.'],
      ['Check the goodness of fit', ['Under Fit, check the parameters, with their standard error and 95% interval.', 'Look at the Residuals chart: the points should be scattered at random around zero.', 'Read the warnings. The word Caution, in the list of models, marks a fit that needs attention.'], 'The first model in the list is the best among those tested, but it may still be unsuitable. Very wide intervals or residuals with a clear pattern indicate that the data do not support the curve.'],
      ['Leave out a suspicious point', ['Click the row number in the data table, or the point on the chart. Under Fit, the Leave out button does the same.', 'The point stays in the table, crossed out, and is shown hollow on the chart. The fit is redone without it.', 'To undo, click again or use Include all.'], 'A typing or measurement error can change the whole curve. Leave a point out only when there is a known reason, and state it in the paper.'],
      ['Calculate values from the curve', ['Click Calculate, below the equation.', 'The maximum and minimum of the curve and the x at 95% of the response are shown. The percentage can be changed, and it can be taken on the maximum response or on the total change.', 'Type values of x to estimate y, or values of y to find x.'], 'These are the values usually reported, such as the requirement or the age at which a weight is reached. The 95% interval shows how precise each one is.'],
      ['Analyse the growth', ['Click Growth, below the equation.', 'Velocity, acceleration, forces and kinetic energy are shown. When the curve has an inflection point, so are the points and phases of growth.', 'Some models, such as the broken-line, do not allow this analysis. In that case, a message suggests others.'], 'The inflection shows when growth is fastest and from what moment it begins to slow down.'],
    ]],
    ['Use the result', [
      ['Download or share', ['Click Download, at the top of the page.', 'Select the chart as PNG or SVG, the Excel workbook with all the results in sheets, the table as CSV, or the report to print or save as PDF.', 'Copy link creates an address that opens the site with your data.'], 'The chart is saved in high resolution, ready for papers. With the link, another person can check the same analysis without receiving files. As the link contains the data, send it only to those who may see them.'],
      ['Generate test data', ['Below the table, click Generate test data.', 'Select the model and enter the range of x, the number of points and the random variation.', 'To go back, click Return to the previous data.'], 'With data created from a known model, it is possible to check whether the program identifies it. This is useful for teaching and for planning the number of points of an experiment.'],
    ]],
  ],
};
const es = {
  title: 'Cómo usar el PPM', close: 'Cerrar', why: '¿Por qué?', go: 'Ver en la pantalla', optional: 'opcional',
  lead: 'El PPM ajusta modelos no lineales a sus datos e indica cuál de ellos los describe mejor. Siga las etapas en el orden presentado: cada una explica qué hacer y el motivo.',
  flow: [['Usted informa', 'dos columnas del experimento: x (como edad o dosis) e y (como peso o respuesta).'], ['El PPM calcula', 'el ajuste de 37 modelos a la vez y los clasifica del mejor al peor.'], ['Usted recibe', 'la curva, la ecuación, los parámetros y el análisis de crecimiento.']],
  end: 'Los cálculos se hacen en el navegador y los datos no se envían. Quedan almacenados en este navegador y estarán disponibles en el próximo acceso.',
  phases: [
    ['Informe los datos', [
      ['Conozca el programa con un ejemplo', ['En Abrir un ejemplo, seleccione un conjunto de datos de la planilla original o uno de los ejemplos con datos ficticios, hechos para las curvas nuevas.', 'El resultado se presenta a continuación. El ejemplo sustituye los datos que estén en la tabla.'], 'El ejemplo muestra el formato de los datos y el tipo de resultado, antes de informar los suyos.'],
      ['Organice los datos en dos columnas', ['En Excel, coloque x en la primera columna e y en la segunda, con una observación por fila.', 'Las repeticiones del mismo x deben quedar en filas separadas.', 'Se necesitan al menos 5 puntos, con 3 valores diferentes de x. El límite es de 1000 puntos.'], 'Los modelos tienen de 2 a 6 parámetros por estimar. Cuantos más puntos haya, y mejor distribuidos a lo largo de la curva, más confiable es la estimación.'],
      ['Pegue los datos o abra un archivo', ['Haga clic en Limpiar para vaciar la tabla.', 'Copie las dos columnas de Excel, haga clic en la primera celda y pegue. También es posible escribir los valores.', 'Si la primera fila copiada tiene los nombres de las columnas, estos pasan a identificar los ejes del gráfico. Los nombres también se pueden escribir en la parte superior de la tabla.', 'Si lo prefiere, haga clic en Abrir archivo Excel o CSV y elija la hoja y las columnas de x e y.'], 'El cálculo se rehace con cada cambio. No es necesario informar valores iniciales para los parámetros, como exige el Solver de Excel.'],
    ]],
    ['Interprete el resultado', [
      ['Identifique el mejor modelo', ['El título del resultado indica el modelo que mejor describe los datos.', 'La lista Modelos presenta la clasificación por el AICc. Cuanto menor el AICc, mejor.', 'La columna Dif. muestra la distancia hasta el primero. Por debajo de 2, la diferencia es demasiado pequeña para preferir uno de los dos.'], 'El AICc considera la calidad del ajuste y también el número de parámetros. El R² por sí solo no es suficiente, pues tiende a favorecer los modelos con más parámetros.'],
      ['Seleccione los modelos por la finalidad', ['En Mostrar modelos para, seleccione Crecimiento, Requerimiento y dosis-respuesta, Leche, huevos y curvas con pico o Degradación, gases y recambio.', 'La opción Solo los de la planilla original presenta la clasificación de los 23 modelos de la planilla.', 'La diferencia de AICc pasa a calcularse entre los modelos del grupo.'], 'Un modelo puede ajustarse bien y no tener sentido para el experimento. Seleccionar la finalidad antes de comparar evita elegir una curva que no se puede interpretar.'],
      ['Compare las curvas en el gráfico', ['Haga clic en un modelo de la lista para ver su curva, su ecuación y sus parámetros.', 'Marque Comparar en hasta dos modelos para mostrarlos con el seleccionado.', 'Pase el cursor sobre el gráfico para leer los valores observados y estimados.', 'Debajo del gráfico, marque Banda de confianza o Banda de predicción para ver la incertidumbre de la curva.'], 'Los modelos con AICc cercano pueden tener curvas diferentes. El conocimiento del experimento ayuda a definir cuál es la más adecuada.'],
      ['Verifique la calidad del ajuste', ['En Ajuste, verifique los parámetros, con el error estándar y el intervalo del 95%.', 'Observe el gráfico de Residuos: los puntos deben estar dispersos al azar alrededor del cero.', 'Lea los avisos. La palabra Cautela, en la lista de modelos, indica un ajuste que exige atención.'], 'El primer modelo de la lista es el mejor entre los probados, pero puede no ser adecuado. Intervalos muy amplios o residuos con un patrón definido indican que los datos no sustentan la curva.'],
      ['Retire un punto sospechoso', ['Haga clic en el número de la fila, en la tabla de datos, o en el punto del gráfico. En Ajuste, el botón Retirar hace lo mismo.', 'El punto permanece en la tabla, tachado, y aparece vacío en el gráfico. El ajuste se rehace sin él.', 'Para deshacer, haga clic de nuevo o use Incluir todos.'], 'Un error de escritura o de medida puede cambiar toda la curva. Retire un punto solo cuando haya un motivo conocido, e infórmelo en el trabajo.'],
      ['Calcule valores de la curva', ['Haga clic en Calcular, debajo de la ecuación.', 'Se presentan el máximo y el mínimo de la curva y el x al 95% de la respuesta. El porcentaje se puede cambiar, y el cálculo se puede hacer sobre la respuesta máxima o sobre la variación total.', 'Escriba valores de x para estimar y, o valores de y para encontrar x.'], 'Son los valores que suelen ir al trabajo, como el requerimiento o la edad en que se alcanza un peso. El intervalo del 95% muestra la precisión de cada uno.'],
      ['Analice el crecimiento', ['Haga clic en Crecimiento, debajo de la ecuación.', 'Se presentan la velocidad, la aceleración, las fuerzas y la energía cinética. Cuando la curva tiene punto de inflexión, también los puntos y las fases del crecimiento.', 'Algunos modelos, como el broken-line, no permiten este análisis. En ese caso, un mensaje sugiere otros.'], 'La inflexión muestra en qué momento el crecimiento es más rápido y a partir de cuándo comienza a desacelerar.'],
    ]],
    ['Utilice el resultado', [
      ['Descargue o comparta', ['Haga clic en Descargar, en la parte superior de la página.', 'Seleccione el gráfico en PNG o SVG, la planilla Excel con todos los resultados en hojas, la tabla en CSV o el informe para imprimir o guardar en PDF.', 'Copiar enlace genera una dirección que abre el sitio con sus datos.'], 'El gráfico se guarda en alta resolución, para artículos. Con el enlace, otra persona verifica el mismo análisis sin recibir archivos. Como el enlace contiene los datos, envíelo solo a quien pueda verlos.'],
      ['Genere datos de prueba', ['Debajo de la tabla, haga clic en Generar datos de prueba.', 'Seleccione el modelo e informe el intervalo de x, el número de puntos y la variación aleatoria.', 'Para regresar, haga clic en Volver a los datos anteriores.'], 'Con datos creados a partir de un modelo conocido, es posible verificar si el programa lo identifica. Es un recurso útil en la enseñanza y en la planificación del número de puntos del experimento.'],
    ]],
  ],
};

export function guide(lang) {
  const g = { pt, en, es }[lang] ?? pt; let n = 0;
  return { ...g, phases: g.phases.map(([name, steps]) => ({ name, steps: steps.map(([title, todo, why]) => ({ title, do: todo, why, go: GO[n], optional: OPTIONAL.includes(n++) })) })) };
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function open(...where) {
  const g = guide(...where);
  let box = document.querySelector('#guide');
  if (!box) {
    document.body.insertAdjacentHTML('beforeend', '<dialog class="guide" id="guide" aria-labelledby="g-title"></dialog>');
    box = document.querySelector('#guide');
    box.addEventListener('click', (e) => {
      if (e.target === box || e.target.closest('[data-close]')) return box.close();
      const go = e.target.closest('[data-go]'); if (go) { box.close(); spot(go.dataset.go); }
    });
  }
  box.innerHTML = `<div class="g-head"><h2 id="g-title">${esc(g.title)}</h2><button type="button" class="g-x" data-close aria-label="${esc(g.close)}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button></div>
    <div class="g-body" tabindex="0" role="region" aria-labelledby="g-title">
      <p class="g-lead">${esc(g.lead)}</p>
      <ol class="g-flow">${g.flow.map(([a, b]) => `<li><strong>${esc(a)}</strong> ${esc(b)}</li>`).join('')}</ol>
      ${g.phases.map((ph) => `<section class="g-phase"><h3>${esc(ph.name)}</h3><ol class="g-steps">${ph.steps.map((s) => `<li class="g-step">
        <h4>${esc(s.title)}${s.optional ? ` <span class="g-tag">${esc(g.optional)}</span>` : ''}</h4>
        <ul class="g-do">${s.do.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <p class="g-why"><strong>${esc(g.why)}</strong> ${esc(s.why)}</p>
        <button type="button" class="g-go" data-go="${esc(s.go).replace(/"/g, '&quot;')}">${esc(g.go)} <span aria-hidden="true">↗</span></button></li>`).join('')}</ol></section>`).join('')}
      <p class="g-end">${esc(g.end)}</p>
    </div>`;
  box.showModal(); box.querySelector('.g-body').scrollTop = 0;
}
function spot(go) { // point at the part of the page a step talks about; "|" separates the place from the one to use when it is not on the page
  const el = go.split('|').map((q) => document.querySelector(q)).find((e) => e?.getClientRects().length); if (!el) return;
  el.classList.remove('spot'); void el.offsetWidth; el.classList.add('spot'); setTimeout(() => el.classList.remove('spot'), 3200); // first the class: it keeps the place clear of the fixed header
  el.scrollIntoView({ block: el.offsetHeight > innerHeight * .8 ? 'start' : 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
