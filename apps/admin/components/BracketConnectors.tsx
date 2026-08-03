"use client";

import { useLayoutEffect, useState, type RefObject } from "react";

type Connector = { id: string; path: string };

export default function BracketConnectors({
  containerRef,
}: {
  containerRef: RefObject<HTMLElement | null>;
}) {
  const [drawing, setDrawing] = useState<{
    width: number;
    height: number;
    connectors: Connector[];
  }>({ width: 0, height: 0, connectors: [] });

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const draw = () => {
      const bounds = container.getBoundingClientRect();
      const nodes = Array.from(
        container.querySelectorAll<HTMLElement>(
          "[data-bracket-round][data-bracket-slot]",
        ),
      );
      const positions = new Map(
        nodes.map((node) => [
          `${node.dataset.bracketRound}:${node.dataset.bracketSlot}`,
          node.getBoundingClientRect(),
        ]),
      );
      const connectors = nodes.flatMap((node): Connector[] => {
        const round = Number(node.dataset.bracketRound);
        const slot = Number(node.dataset.bracketSlot);
        const destination = positions.get(
          `${round + 1}:${Math.ceil(slot / 2)}`,
        );
        if (!destination) return [];
        const source = node.getBoundingClientRect();
        const startX = source.right - bounds.left;
        const startY = source.top - bounds.top + source.height / 2;
        const endX = destination.left - bounds.left;
        const endY = destination.top - bounds.top + destination.height / 2;
        const middleX = startX + (endX - startX) / 2;
        return [
          {
            id: `${round}:${slot}`,
            path: `M ${startX} ${startY} H ${middleX} V ${endY} H ${endX}`,
          },
        ];
      });
      setDrawing({
        width: container.scrollWidth,
        height: container.scrollHeight,
        connectors,
      });
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(container);
    container
      .querySelectorAll<HTMLElement>("[data-bracket-round][data-bracket-slot]")
      .forEach((node) => observer.observe(node));
    window.addEventListener("resize", draw);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", draw);
    };
  }, [containerRef]);

  return (
    <svg
      aria-hidden="true"
      width={drawing.width}
      height={drawing.height}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 0,
        overflow: "visible",
        pointerEvents: "none",
      }}
    >
      {drawing.connectors.map((connector) => (
        <path
          key={connector.id}
          d={connector.path}
          fill="none"
          stroke="#8f989c"
          strokeWidth="1.2"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
