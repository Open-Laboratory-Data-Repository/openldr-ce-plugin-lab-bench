# Laboratório

Os postos de trabalho ligam o paciente, a requisição, a amostra e o relatório emitido. O menu no canto superior direito depende do separador. Na receção, pode registar um paciente, criar uma requisição ou receber uma amostra. Abra o registo para atuar sobre esse paciente, teste ou relatório.

## Receber um paciente

1. Em Reception, procure o identificador exato. Confirme o nome e a data de nascimento.
2. Se não houver correspondência, escolha Register patient. Indique o nome, a data de nascimento, a unidade e o identificador.
3. Guarde o paciente e escolha Create order na ficha.

## Pedir e receber análises

1. Leia o número da requisição. Selecione a unidade e todas as análises. Indique o requisitante e a urgência. Para remover uma análise selecionada, clique na respetiva linha.
2. Escolha Create order e abra uma análise. Confirme a etiqueta e o tipo de amostra. Indique a hora da colheita, se conhecida.
3. Escolha Receive specimen. Para devolver um pedido, indique o motivo e escolha Return to site. Reject specimen permite pedir nova colheita.

## Registar, rever e emitir

1. Em Result entry, abra a análise e escolha Start work. Preencha os resultados. Escolha Save draft ou Submit result for review.
2. Outro operador abre Review. Escolhe Accept result ou indica o motivo e escolhe Return for correction.
3. Escolha Issue report to CE com uma conta autorizada para todas as unidades. Em Reports, Download report guarda uma cópia do relatório.
4. Para corrigir um relatório, abra a análise, indique o motivo e escolha Amend report. A nova edição exige revisão independente.

Para um teste numérico, confira o intervalo de referência do paciente. Se necessário, selecione outro intervalo aplicável no catálogo. A revisão mostra o intervalo salvo e a comparação com a medição. Se o catálogo mudar após o envio, devolva o resultado para nova submissão.

## Acompanhar a qualidade

1. Em Quality, crie um lote de controlo ou uma amostra de avaliação externa em Add quality program.
2. Introduza os limites atribuídos, a unidade e a medição. Escolha Record measurement.
3. Se a medição ficar fora dos limites, registe a ação corretiva no histórico.

Em Reception, leia ou introduza o identificador exato do doente e prima Enter. Abra a ficha a partir do resultado. Queues permite consultar as entradas e passar para os testes ou a revisão.

## Libertação automática e rejeição definitiva

Em Settings, ative a libertação automática se a política do laboratório o permitir. Por predefinição está desativada. O teste em CE também tem de permitir a libertação sem verificação. Valores críticos, alterações e resultados transcritos de outro laboratório passam por revisão. Em Reception, use Reject without redraw para registar uma rejeição definitiva. Um operador com acesso a todas as unidades pode repetir o envio em Review → Final rejections.

## Encaminhamento e qualidade

Abra um teste recebido e indique o laboratório de destino e a referência de seguimento. Em Referrals, confirme a receção ou troque o ficheiro de encaminhamento. O destinatário seleciona o doente e o teste locais e devolve a edição publicada. Verifique a transcrição antes de publicar o resultado local.

Em Quality, selecione Proficiency schemes. Inscreva o programa, crie um ciclo, adicione os testes e registe os resultados. Registe a revisão, o comprovativo de envio e a avaliação do fornecedor. Documente as ações corretivas antes de encerrar o ciclo. Abra um lote de controlo para consultar o gráfico de medições e os alertas relativos à média e ao desvio padrão atribuídos.

## Ficheiros e relatórios

Em Result entry, exporte a folha do teste que assumiu. Preencha-a em Laboratory files. Importe o ficheiro no mesmo teste, confira a pré-visualização e guarde o rascunho. Se a revisão tiver mudado, exporte uma nova folha. Também pode importar um ficheiro de resultados finais HL7 ORU. Em Reports, exporte a edição e abra-a em Laboratory files para imprimir ou guardar o PDF. Lab activity report exporta volumes e tempos por teste e período.

## Procurar e abrir um registo

Quando os separadores deixam de caber, use o seletor de departamento acima da barra de ferramentas. O departamento atual continua selecionado.

O menu ⋯ junto ao título da ficha contém as ações e Close. Também pode premir Esc ou clicar fora da ficha.

Clique na linha para abrir a ficha. Com o teclado, selecione o nome e prima Enter. O menu ⋯ continua disponível em separado.

Em Patients, procure pelo nome ou identificador. Orders procura o número da requisição. Em Result entry, leia a etiqueta da amostra ou filtre pelo número da requisição. Review procura a requisição e permite filtrar por teste, operador, secção ou prioridade. Reports distingue as edições atuais das substituídas. Quality procura o lote ou programa selecionado. Referrals mostra o laboratório de destino e a referência de seguimento. Test catalog procura pelo nome ou código do teste.

Em Settings, procure a unidade executante pelo nome ou código. Adicione ou edite uma entrada no menu da lista e escolha Save settings. Desativar uma entrada preserva os registos anteriores. Para uma devolução, alteração, referenciação ou ação corretiva, selecione o código e a descrição. Uma entrada como Outro pede uma explicação.

Para associar um paciente, abra o seletor Patient. Se tiver acesso à lista, pesquise por nome ou identificador, ou percorra as páginas. Se tiver apenas acesso à pesquisa exata, introduza o identificador completo e inicie a pesquisa. Confira os dados do paciente antes de o associar. Para retirar um motivo antes de guardar, escolha Clear selection na lista. A explicação também será apagada.

## Abrir uma edição do relatório de laboratório

1. No Laboratório, abra Relatórios. Procure o número da requisição e selecione a edição que pretende consultar.
2. Selecione **Open edition … in CE Reports**. Confira o número da edição, a data de emissão e os resultados. **Versão anterior** indica que existe uma versão mais recente no CE.
3. Selecione **Voltar ao relatório do laboratório** para regressar à mesma edição. Se a edição estiver indisponível no CE, a cópia emitida continua disponível no painel do laboratório.

## Verificar os encaminhamentos a cada cinco minutos

No laboratório de destino, associe uma conta de intercâmbio dedicada à unidade de origem. Na origem, confirme a impressão digital do certificado com o administrador do destino antes de confiar nele. Crie um conector HTTPS com a conta e a chave de acesso do destino. Autorize o Lab Bench a usar o conector e ative o acesso à rede. Nas configurações do laboratório, selecione a unidade executora, abra **Referral route**, informe o código do destino, selecione o conector e salve. Reabra a rota para copiar os identificadores da rota e do conector.

Na origem, crie uma conta separada, restrita à unidade executora, com a permissão **Poll referral status**. Nas configurações de rede, ative **Let workflows call this OpenLDR** e copie a origem local exibida. Importe `config/referral-poll-workflow.json` em Workflows, uma vez por rota. O fluxo começa desativado. Abra **Check referral**, substitua LOCAL_ORIGIN na URL e substitua ROUTE_ID e CONNECTOR_ID no corpo da requisição. No campo de cabeçalhos, insira o JSON abaixo e troque LOCAL_KEY pela chave da conta local. Salve e ative o agendamento.

```json
{"Content-Type":"application/json","Authorization":"Bearer LOCAL_KEY"}
```

Execute o fluxo e consulte o histórico. Cada execução verifica no máximo um encaminhamento. O destino associa o envio ao paciente e ao exame. O laudo assinado retorna para verificação local. Durante uma interrupção, use **Check now** ou **Export dispatch file**. Ao renovar as chaves, atualize a do destino no conector e a da conta local nos cabeçalhos do fluxo.

Para emitir o laudo, o revisor no destino precisa de acesso ao Lab Bench, permissão para revisar resultados, acesso a todas as unidades e a permissão patients.find ou patients.view.

Quando a equipe encaminha uma amostra com uma rota salva, o Lab Bench prepara o arquivo imediatamente. A próxima verificação agendada dessa amostra envia o arquivo. Para um encaminhamento anterior à configuração da rota ou a este recurso, selecione **Check now** uma vez. A ficha mostra o horário da falha. Uma verificação bem-sucedida remove o aviso. O CE cifra os cabeçalhos ao salvar. Exporte um modelo com o campo de cabeçalhos vazio. Nunca distribua uma chave ativa com um fluxo exportado.

A exportação e as novas tentativas usam o arquivo preparado. Alterações posteriores nos dados do paciente não o modificam. Se a preparação falhar ao encaminhar a amostra, um profissional com acesso ao paciente pode selecionar **Check now** para preparar o arquivo.
