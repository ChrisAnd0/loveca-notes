// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GLOSSARY } from "@/lib/card-text/glossary";
import { CardIcon } from "./card-icon";

describe("<CardIcon>", () => {
  it("draws the self-hosted icon, named in English", () => {
    const pink = GLOSSARY.find((e) => e.id === "heart-pink")!;
    render(<CardIcon entry={pink} />);

    const img = screen.getByRole("img", { name: "Pink Heart" });
    expect(img.getAttribute("src")).toBe("/card-icons/heart-pink.png");
    expect(img.getAttribute("title")).toBe("Pink Heart");
  });
});
