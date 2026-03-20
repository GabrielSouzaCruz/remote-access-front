# RemoteAccess — Frontend Desktop (Electron)

## Pré-requisitos

- Node.js 18+
- Backend rodando (`docker-compose up -d` na pasta `remote-access`)

## Instalação

```powershell
cd remote-access-electron
npm install
```

## Execução

```powershell
# Modo desenvolvimento (abre DevTools)
npm run dev

# Modo normal
npm start
```

## Build para distribuição

```powershell
# Windows (.exe instalador)
npm run dist:win

# O instalador estará em: dist/RemoteAccess Setup x.x.x.exe
```

## Como usar

### Como Host (compartilhar tela)

1. Abra o app → clique em **Compartilhar Tela**
2. Anote seu **Device ID** (ex: `526-472-783`) e a **senha**
3. Clique em **Ativar**
4. Quando um cliente conectar, uma janela de aprovação aparece
5. Clique **Aceitar** — a tela é transmitida automaticamente

### Como Cliente (acessar remotamente)

1. Abra o app → clique em **Acessar Remoto**
2. Digite o **Device ID** do host e a **senha**
3. Clique **Conectar**
4. Aguarde o host aceitar
5. A janela de sessão abre com a tela remota
6. Clique em **⌨ Controle: OFF** para ativar mouse/teclado

## Estrutura

```
remote-access-electron/
├── main/
│   └── index.js          # Processo principal Electron
├── preload/
│   └── index.js          # Bridge segura (contextBridge)
├── renderer/
│   ├── index.html        # UI principal (home/host/client)
│   ├── session.html      # Janela de sessão remota
│   └── js/
│       ├── state.js      # Estado reativo
│       ├── api.js        # Cliente REST
│       ├── signaling.js  # Cliente WebSocket
│       └── webrtc.js     # Peer connection + streams
└── package.json
```

## Configurações

Clique em **⚙ Configurações** no app para alterar:
- URL do servidor WebSocket (padrão: `ws://localhost:3000/signal`)
- URL da API REST (padrão: `http://localhost:3000`)

Para usar em rede local, substitua `localhost` pelo IP do servidor.
Para usar via internet, configure HTTPS/WSS no servidor.

## Atalhos de teclado (na sessão)

| Tecla | Ação |
|---|---|
| `Esc` | Desativar controle remoto |
| `F11` | Fullscreen |
