# dApp «Голосование»

Веб-приложение на React, которое подключается к смарт-контракту `Voting` из первой части через MetaMask. Пользователь голосует за варианты, владелец добавляет варианты и завершает голосование.

## Стек

- React 19
- Vite
- ethers v6
- MetaMask
- Solidity-контракт `Voting` из репозитория [voting-project](https://github.com/IBauliev/voting-project)

## Что умеет приложение

- Подключение MetaMask и показ сокращённого адреса.
- Проверка сети: нужна Hardhat Local с Chain ID `31337`.
- Предупреждение, если сеть неправильная, и кнопка переключения.
- Реакция на смену аккаунта в MetaMask.
- Список вариантов с названием и количеством голосов.
- Статус голосования: открыто или завершено.
- Информация о пользователе: голосовал ли он и является ли владельцем.
- Победитель после завершения голосования.
- Кнопка «Голосовать» у каждого варианта.
- Форма добавления варианта и кнопка завершения голосования для владельца.
- Понятные ошибки на русском языке.
- Режим просмотра без MetaMask: данные читаются с локальной ноды, действия отключены.

## Структура

```text
voting-dapp/
├── public/
│   └── favicon.svg
├── src/
│   ├── abi/
│   │   └── Voting.json
│   ├── App.css
│   ├── App.jsx
│   ├── config.js
│   ├── index.css
│   └── main.jsx
├── index.html
├── package.json
├── vite.config.js
└── README.md
```

## Требования

- Node.js и npm.
- MetaMask.
- Запущенная локальная нода Hardhat.
- Развёрнутый контракт `Voting`.

## Запуск контракта

Сначала запустите первую часть:

```bash
cd ../voting-project
npx hardhat node
```

Во втором терминале:

```bash
npx hardhat run scripts/deploy.js --network localhost
```

Контракт развернётся по адресу:

```text
0x5FbDB2315678afecb367f032d93F642f64180aa3
```

## Запуск приложения

```bash
npm install
npm run dev
```

Приложение откроется на `http://localhost:5173`.

## Настройка MetaMask

Добавьте сеть:

- Network name: `Hardhat Local`
- RPC URL: `http://127.0.0.1:8545`
- Chain ID: `31337`
- Currency symbol: `ETH`

Импортируйте приватный ключ одного из тестовых аккаунтов, которые печатает `npx hardhat node`.

- Аккаунт #0 это владелец контракта.
- Аккаунты #1 и #2 подойдут для голосования.

Это тестовые аккаунты и тестовые 10 000 ETH. На реальной сети такие ключи использовать нельзя.

## Адрес контракта и ABI

Адрес лежит в `src/config.js`:

```js
export const CONTRACT_ADDRESS =
  "0x5FbDB2315678afecb367f032d93F642f64180aa3";
```

ABI лежит в `src/abi/Voting.json`. Если контракт изменился, скопируйте поле `abi` из файла:

```text
voting-project/artifacts/contracts/Voting.sol/Voting.json
```

## Ошибки

Приложение переводит ошибки контракта и MetaMask на русский язык:

- отказ пользователя в MetaMask;
- `Only owner` и `NotOwner`;
- `Already voted` и `AlreadyVoted`;
- `Voting is closed` и `VotingClosed`;
- `No such option` и `NoSuchOption`;
- `Empty name` и `EmptyName`;
- `Voting is not finished` и `VotingNotFinished`;
- `No options` и `NoOptions`.

## Режим просмотра

Если MetaMask не установлен, приложение показывает сообщение и читает данные с локальной ноды через `JsonRpcProvider`. Голосовать в этом режиме нельзя. Это удобно, чтобы проверить, что контракт задеплоен и данные читаются.

## Важно

- Локальная нода хранит состояние в памяти. После перезапуска контракт нужно задеплоить заново.
- При чистом деплое с аккаунта #0 адрес контракта будет тем же.
- Если меняете адрес или сеть, обновите `src/config.js`.
