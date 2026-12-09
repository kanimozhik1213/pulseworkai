import { render, screen, fireEvent, act } from "@testing-library/react";
import {
  Avatar,
  PriorityBadge,
  CapacityMeter,
  Modal,
  TypingText,
} from "../../src/components/dashboard/ui";

describe("PriorityBadge", () => {
  it("shows the priority text", () => {
    render(<PriorityBadge priority="High" />);
    expect(screen.getByText("High")).toBeInTheDocument();
  });

  it("does not crash for an unknown priority", () => {
    render(<PriorityBadge priority="Whatever" />);
    expect(screen.getByText("Whatever")).toBeInTheDocument();
  });
});

describe("CapacityMeter", () => {
  it("shows Available at 0 tasks", () => {
    render(<CapacityMeter active={0} />);

    expect(screen.getByText("Available")).toBeInTheDocument();
    expect(screen.getByText("0% capacity")).toBeInTheDocument();
  });

  it("shows Busy at 3 tasks", () => {
    render(<CapacityMeter active={3} />);

    expect(screen.getByText("Busy")).toBeInTheDocument();
    expect(screen.getByText("60% capacity")).toBeInTheDocument();
  });

  it("shows Overloaded above 4 tasks", () => {
    render(<CapacityMeter active={5} />);

    expect(screen.getByText("Overloaded")).toBeInTheDocument();
    expect(screen.getByText("100% capacity")).toBeInTheDocument();
  });
});

describe("Avatar", () => {
  it("shows initials when there is no picture", () => {
    render(<Avatar name="Karthik Kumar" />);
    expect(screen.getByText("KK")).toBeInTheDocument();
  });

  it("shows the profile picture when a URL is given", () => {
    render(<Avatar name="Priya" imageUrl="https://example.com/priya.png" />);

    expect(screen.getByAltText("Priya profile")).toHaveAttribute(
      "src",
      "https://example.com/priya.png"
    );
  });

  it("calls onImageSelect when an editable avatar gets a file", () => {
    const onImageSelect = jest.fn();
    const { container } = render(
      <Avatar name="Divya" editable onImageSelect={onImageSelect} />
    );

    const file = new File(["x"], "me.png", { type: "image/png" });
    const input = container.querySelector('input[type="file"]');

    fireEvent.change(input, { target: { files: [file] } });

    expect(onImageSelect).toHaveBeenCalledWith(file);
  });

  it("has no file input when it is not editable", () => {
    const { container } = render(<Avatar name="Divya" />);
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });
});

describe("Modal", () => {
  it("shows the title and content", () => {
    render(
      <Modal title="Create Employee" onClose={() => {}}>
        <p>Body text</p>
      </Modal>
    );

    expect(screen.getByText("Create Employee")).toBeInTheDocument();
    expect(screen.getByText("Body text")).toBeInTheDocument();
  });

  it("closes with the Escape key", () => {
    const onClose = jest.fn();

    render(
      <Modal title="T" onClose={onClose}>
        <p>Body</p>
      </Modal>
    );

    fireEvent.keyDown(window, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes with the close button", () => {
    const onClose = jest.fn();

    render(
      <Modal title="T" onClose={onClose}>
        <p>Body</p>
      </Modal>
    );

    fireEvent.click(screen.getByLabelText("Close"));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes when the dark background is clicked, not the content", () => {
    const onClose = jest.fn();

    const { container } = render(
      <Modal title="T" onClose={onClose}>
        <p>Body</p>
      </Modal>
    );

    fireEvent.mouseDown(screen.getByText("Body"));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.mouseDown(container.firstChild);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("TypingText", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("types the text one letter at a time", () => {
    const { container } = render(<TypingText text="Hi!" speed={10} />);

    expect(container.textContent).not.toContain("Hi!");

    act(() => {
      jest.advanceTimersByTime(10);
    });
    expect(container.textContent).toContain("H");
    expect(container.textContent).not.toContain("Hi!");

    act(() => {
      jest.advanceTimersByTime(30);
    });
    expect(container.textContent).toBe("Hi!");
  });
});