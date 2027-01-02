# PPM

Versão para a internet da planilha PPM (Programa Prático de Modelagem), de Manoel Garcia Neto e Silvia Helena Venturoli Perri (FMVA Araçatuba, Unesp). Ajusta 37 modelos aos dados (os 23 da planilha e 14 acrescentados ao site), compara os resultados pelo AICc e por teste estatístico, permite definir a curva final, calcula exigências e outros valores da curva com intervalo de confiança e faz a análise de crescimento. Em português, inglês e espanhol.

Site: https://ppm-modelagem.github.io/

HTML, CSS e JavaScript, sem dependências. Os cálculos são feitos no navegador e os dados não são enviados.

Dados em tempo real: `js/link.js` lê um link informado pelo usuário (planilha Google, CSV ou JSON) ao abrir a página e a cada minuto, e é o mesmo arquivo do PPFM e do PPO: uma correção em um deve ir para os outros. `js/linkbox.js` é a janela. O link fica somente no navegador e não entra em Copiar link.

Para abrir no computador:

    python3 -m http.server 8787 --bind 127.0.0.1

Depois, acesse http://127.0.0.1:8787/.
