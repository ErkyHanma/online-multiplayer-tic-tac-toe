import { useEffect, useState } from "react";

type CounterProps = {
  turnDeadline: number | null;
};

const getRemainingSeconds = (turnDeadline: number | null) => {
  if (turnDeadline === null) return 0;

  return Math.max(0, Math.ceil((turnDeadline - Date.now()) / 1000));
};

const Counter = ({ turnDeadline }: CounterProps) => {
  const [count, setCount] = useState(() =>
    getRemainingSeconds(turnDeadline),
  );

  useEffect(() => {
    const updateCount = () => {
      setCount(getRemainingSeconds(turnDeadline));
    };

    updateCount();

    if (turnDeadline === null) return;

    const timer = setInterval(updateCount, 250);
    return () => clearInterval(timer);
  }, [turnDeadline]);

  return (
    <div>
      <h1>{count}</h1>
    </div>
  );
};

export default Counter;
