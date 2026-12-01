import { useCallback, useEffect, useMemo, useState } from "react";
import { BrowserProvider, Contract, JsonRpcProvider } from "ethers";
import VotingABI from "./abi/Voting.json";
import {
  CONTRACT_ADDRESS,
  HARDHAT_CHAIN_ID,
  HARDHAT_CHAIN_ID_HEX,
  HARDHAT_NETWORK,
} from "./config";
import "./App.css";

// Part 1 uses require strings. Part 2 also supports custom errors:
// in ethers v6 the name is available in error.revert?.name.
const ERROR_MESSAGES = {
  NotOwner: "Только владелец может это сделать.",
  AlreadyVoted: "Вы уже голосовали.",
  VotingClosed: "Голосование уже завершено.",
  NoSuchOption: "Такого варианта нет.",
  EmptyName: "Название варианта не может быть пустым.",
  VotingNotFinished: "Голосование ещё не завершено.",
  NoOptions: "Сначала добавьте хотя бы один вариант.",
  "Only owner": "Только владелец может это сделать.",
  "Already voted": "Вы уже голосовали.",
  "Voting is closed": "Голосование уже завершено.",
  "No such option": "Такого варианта нет.",
  "Empty name": "Название варианта не может быть пустым.",
  "Voting is not finished": "Голосование ещё не завершено.",
  "No options": "Сначала добавьте хотя бы один вариант.",
};

function translateError(error) {
  if (!error) {
    return "Не удалось выполнить действие. Попробуйте ещё раз.";
  }

  if (error.code === 4001 || error.code === "ACTION_REJECTED") {
    return "Вы отклонили запрос в MetaMask.";
  }

  if (error.code === "INSUFFICIENT_FUNDS") {
    return "Недостаточно ETH для оплаты газа.";
  }

  const revertName = error.revert?.name;
  const reason = error.reason;
  const key = revertName || reason;

  if (key && ERROR_MESSAGES[key]) {
    return ERROR_MESSAGES[key];
  }

  const message = `${error.shortMessage || ""} ${error.message || ""}`;

  if (message.toLowerCase().includes("user rejected")) {
    return "Вы отклонили запрос в MetaMask.";
  }

  if (
    message.toLowerCase().includes("could not coalesce") ||
    message.toLowerCase().includes("failed to fetch")
  ) {
    return "Не удалось подключиться к локальной сети. Проверьте, что npx hardhat node запущен.";
  }

  return "Не удалось выполнить действие. Проверьте MetaMask и попробуйте ещё раз.";
}

function shortAddress(address) {
  if (!address) return "";
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export default function App() {
  const [hasWallet, setHasWallet] = useState(() => Boolean(window.ethereum));
  const [readOnly, setReadOnly] = useState(false);
  const [account, setAccount] = useState("");
  const [chainId, setChainId] = useState(null);
  const [contract, setContract] = useState(null);
  const [options, setOptions] = useState([]);
  const [votingOpen, setVotingOpen] = useState(null);
  const [owner, setOwner] = useState("");
  const [hasVoted, setHasVoted] = useState(false);
  const [winner, setWinner] = useState(null);
  const [newOption, setNewOption] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [connecting, setConnecting] = useState(false);

  const refresh = useCallback(async (instance, user) => {
    if (!instance) return;

    try {
      const [rawOptions, open, ownerAddress] = await Promise.all([
        instance.getOptions(),
        instance.votingOpen(),
        instance.owner(),
      ]);

      const list = rawOptions.map((option, index) => ({
        id: index,
        name: option.name,
        voteCount: Number(option.voteCount),
      }));

      let voted = false;
      if (user) {
        voted = await instance.hasVoted(user);
      }

      let winnerInfo = null;
      if (!open) {
        const [winnerId, winnerName] = await instance.getWinner();
        const id = Number(winnerId);
        winnerInfo = {
          id,
          name: winnerName,
          voteCount: list[id]?.voteCount ?? 0,
        };
      }

      setOptions(list);
      setVotingOpen(open);
      setOwner(ownerAddress);
      setHasVoted(Boolean(voted));
      setWinner(winnerInfo);
    } catch (err) {
      setError(translateError(err));
    }
  }, []);

  const setup = useCallback(
    async (requestAccounts) => {
      if (!window.ethereum) {
        setHasWallet(false);
        return;
      }

      setHasWallet(true);
      setReadOnly(false);
      setConnecting(true);
      setError("");

      try {
        const provider = new BrowserProvider(window.ethereum);
        const accounts = requestAccounts
          ? await window.ethereum.request({ method: "eth_requestAccounts" })
          : await provider.send("eth_accounts", []);
        const network = await provider.getNetwork();
        const currentChainId = Number(network.chainId);

        setChainId(currentChainId);

        if (!accounts || accounts.length === 0) {
          setAccount("");
          setContract(null);
          setOptions([]);
          setVotingOpen(null);
          setOwner("");
          setHasVoted(false);
          setWinner(null);
          return;
        }

        const signer = await provider.getSigner();
        const instance = new Contract(CONTRACT_ADDRESS, VotingABI, signer);

        setAccount(accounts[0]);
        setContract(instance);

        if (currentChainId !== HARDHAT_CHAIN_ID) {
          setOptions([]);
          setVotingOpen(null);
          setOwner("");
          setHasVoted(false);
          setWinner(null);
          return;
        }

        await refresh(instance, accounts[0]);
      } catch (err) {
        setError(translateError(err));
      } finally {
        setConnecting(false);
      }
    },
    [refresh],
  );

  useEffect(() => {
    const ethereum = window.ethereum;

    if (!ethereum) {
      const provider = new JsonRpcProvider("http://127.0.0.1:8545");
      const instance = new Contract(CONTRACT_ADDRESS, VotingABI, provider);
      setContract(instance);
      setReadOnly(true);
      refresh(instance, "");
      return undefined;
    }

    setup(false);

    const handleAccountsChanged = () => setup(false);
    const handleChainChanged = () => setup(false);

    ethereum.on?.("accountsChanged", handleAccountsChanged);
    ethereum.on?.("chainChanged", handleChainChanged);

    return () => {
      ethereum.removeListener?.("accountsChanged", handleAccountsChanged);
      ethereum.removeListener?.("chainChanged", handleChainChanged);
    };
  }, [setup, refresh]);

  useEffect(() => {
    if (!contract) return undefined;

    const handler = () => {
      refresh(contract, account);
    };

    try {
      contract.on("OptionAdded", handler);
      contract.on("Voted", handler);
      contract.on("VotingEnded", handler);
    } catch {
      return undefined;
    }

    return () => {
      try {
        contract.off("OptionAdded", handler);
        contract.off("Voted", handler);
        contract.off("VotingEnded", handler);
      } catch {
        // Ignore cleanup errors after a network change.
      }
    };
  }, [contract, account, refresh]);

  const runAction = useCallback(
    async (key, action, successMessage) => {
      if (!contract) return false;

      setBusy(key);
      setError("");
      setNotice("");

      try {
        const tx = await action();
        await tx.wait();
        setNotice(successMessage);
        await refresh(contract, account);
        return true;
      } catch (err) {
        setError(translateError(err));
        return false;
      } finally {
        setBusy("");
      }
    },
    [account, contract, refresh],
  );

  const handleVote = async (option) => {
    await runAction(
      `vote-${option.id}`,
      () => contract.vote(option.id),
      `Голос за «${option.name}» учтён.`,
    );
  };

  const handleAddOption = async (event) => {
    event.preventDefault();
    const name = newOption.trim();

    if (!name) {
      setError("Введите название варианта.");
      return;
    }

    const ok = await runAction(
      "add",
      () => contract.addOption(name),
      `Вариант «${name}» добавлен.`,
    );

    if (ok) {
      setNewOption("");
    }
  };

  const handleEndVoting = async () => {
    const confirmed = window.confirm(
      "Завершить голосование? После этого изменить результат нельзя.",
    );
    if (!confirmed) return;

    await runAction(
      "end",
      () => contract.endVoting(),
      "Голосование завершено.",
    );
  };

  const switchNetwork = async () => {
    if (!window.ethereum) return;

    setError("");

    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: HARDHAT_CHAIN_ID_HEX }],
      });
    } catch (err) {
      if (err.code === 4902) {
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [HARDHAT_NETWORK],
          });
        } catch (addError) {
          setError(translateError(addError));
        }
      } else {
        setError(translateError(err));
      }
    }
  };

  const isWrongNetwork =
    Boolean(account) && chainId !== null && chainId !== HARDHAT_CHAIN_ID;
  const isOwner =
    Boolean(account) &&
    Boolean(owner) &&
    account.toLowerCase() === owner.toLowerCase();
  const canVote =
    Boolean(account) &&
    Boolean(votingOpen) &&
    !hasVoted &&
    !isWrongNetwork &&
    busy === "";
  const maxVotes = Math.max(1, ...options.map((option) => option.voteCount));
  const totalVotes = useMemo(
    () => options.reduce((sum, option) => sum + option.voteCount, 0),
    [options],
  );

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">V</div>
          <div>
            <h1>Голосование</h1>
            <p>dApp на React и MetaMask</p>
          </div>
        </div>

        <div className="topbar-right">
          {account && (
            <span
              className={`network ${isWrongNetwork ? "network-bad" : "network-ok"}`}
              title={chainId ? `Chain ID ${chainId}` : ""}
            >
              {isWrongNetwork ? `Сеть ${chainId}` : "Hardhat Local"}
            </span>
          )}

          {account ? (
            <>
              <span className="account-pill" title={account}>
                {shortAddress(account)}
              </span>
              <button
                className="btn btn-ghost"
                type="button"
                onClick={() => refresh(contract, account)}
                disabled={busy !== ""}
              >
                Обновить
              </button>
            </>
          ) : (
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => setup(true)}
              disabled={!hasWallet || connecting}
            >
              {connecting ? "Подключение..." : "Подключить MetaMask"}
            </button>
          )}
        </div>
      </header>

      {!hasWallet && (
        <section className="card notice-card">
          <h2>MetaMask не найден</h2>
          <p>
            Для голосования нужно расширение MetaMask. Сейчас показан режим
            просмотра: данные читаются с локальной ноды.
          </p>
          <a
            className="btn btn-primary"
            href="https://metamask.io/download/"
            target="_blank"
            rel="noreferrer"
          >
            Скачать MetaMask
          </a>
        </section>
      )}

      {hasWallet && !account && (
        <section className="hero card">
          <span className="eyebrow">Локальная сеть Hardhat</span>
          <h2>Подключите кошелёк</h2>
          <p>
            Приложение работает с контрактом Voting из первой части. Перед
            подключением запустите <code>npx hardhat node</code> и задеплойте
            контракт.
          </p>
          <button
            className="btn btn-primary btn-lg"
            type="button"
            onClick={() => setup(true)}
            disabled={connecting}
          >
            {connecting ? "Подключение..." : "Подключить MetaMask"}
          </button>
        </section>
      )}

      {(account || readOnly) && (
        <>
          {isWrongNetwork && (
            <section className="banner banner-warn">
              <div>
                <strong>Неверная сеть.</strong> Нужна сеть Hardhat Local с Chain
                ID 31337.
              </div>
              <button
                className="btn btn-small"
                type="button"
                onClick={switchNetwork}
              >
                Переключить
              </button>
            </section>
          )}

          {error && <div className="banner banner-error">{error}</div>}
          {notice && <div className="banner banner-success">{notice}</div>}

          <section className="stats">
            <div className="stat card">
              <span>Статус</span>
              <strong>
                {votingOpen === null
                  ? "..."
                  : votingOpen
                    ? "Открыто"
                    : "Завершено"}
              </strong>
            </div>
            <div className="stat card">
              <span>Ваш голос</span>
              <strong>
                {account
                  ? hasVoted
                    ? "Уже проголосовали"
                    : "Ещё не голосовали"
                  : "Нет кошелька"}
              </strong>
            </div>
            <div className="stat card">
              <span>Роль</span>
              <strong>
                {account ? (isOwner ? "Владелец" : "Участник") : "Гость"}
              </strong>
            </div>
            <div className="stat card">
              <span>Голосов всего</span>
              <strong>{totalVotes}</strong>
            </div>
          </section>

          {!votingOpen && winner && (
            <section className="winner card">
              <div className="winner-icon">🏆</div>
              <div>
                <span>Победитель</span>
                <h2>{winner.name}</h2>
                <p>
                  Вариант #{winner.id}, {winner.voteCount} голосов
                </p>
              </div>
            </section>
          )}

          <section className="card options-card">
            <div className="card-head">
              <h2>Варианты</h2>
              <span className="muted">
                {votingOpen ? "Голосование идёт" : "Голосование завершено"}
              </span>
            </div>

            {options.length === 0 && (
              <p className="empty">
                Пока нет вариантов. Владелец может добавить первый.
              </p>
            )}

            <div className="options">
              {options.map((option) => {
                const percent = Math.round(
                  (option.voteCount / maxVotes) * 100,
                );
                const isWinner =
                  !votingOpen && winner && winner.id === option.id;
                const isVoting = busy === `vote-${option.id}`;

                let buttonText = "Голосовать";
                if (!votingOpen) buttonText = "Закрыто";
                else if (!account) buttonText = "Только чтение";
                else if (hasVoted) buttonText = "Голос отдан";
                else if (isVoting) buttonText = "...";

                return (
                  <div
                    className={`option ${isWinner ? "option-winner" : ""}`}
                    key={option.id}
                  >
                    <div className="option-main">
                      <div className="option-title">
                        <span className="option-id">#{option.id}</span>
                        <span className="option-name">{option.name}</span>
                        {isWinner && <span className="badge">Победитель</span>}
                      </div>
                      <div className="progress">
                        <div style={{ width: `${percent}%` }} />
                      </div>
                    </div>

                    <div className="option-side">
                      <span className="votes">{option.voteCount}</span>
                      <button
                        className="btn btn-small btn-primary"
                        type="button"
                        onClick={() => handleVote(option)}
                        disabled={!canVote || busy !== ""}
                      >
                        {buttonText}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {isOwner && votingOpen && (
            <section className="card owner-card">
              <div className="card-head">
                <h2>Панель владельца</h2>
                <span className="muted">Доступно только владельцу</span>
              </div>

              <form className="add-form" onSubmit={handleAddOption}>
                <input
                  value={newOption}
                  onChange={(event) => setNewOption(event.target.value)}
                  placeholder="Название нового варианта"
                  maxLength={80}
                  disabled={busy !== ""}
                />
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={busy !== "" || !newOption.trim()}
                >
                  {busy === "add" ? "Добавляю..." : "Добавить вариант"}
                </button>
              </form>

              <button
                className="btn btn-danger"
                type="button"
                onClick={handleEndVoting}
                disabled={busy !== ""}
              >
                {busy === "end" ? "Завершаю..." : "Завершить голосование"}
              </button>
            </section>
          )}

          <footer className="footer">
            <span>Контракт:</span>
            <code>{CONTRACT_ADDRESS}</code>
          </footer>
        </>
      )}
    </div>
  );
}
