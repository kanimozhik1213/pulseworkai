
import todo_list_neon from "./todo_list_neon.png.png";
import staircase_neon from "./staircase_neon.png";
import pencil_checklist_neon from "./pencil_checklist_neon.png";

import { Card, CardContent } from "@/components/ui/card";

import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";

const statuses = [
  {
    id: "todo",
    title: "To-Do",
    image: todo_list_neon,
  },
  {
    id: "inprogress",
    title: "In Progress",
    image: staircase_neon,
  },
  {
    id: "done",
    title: "Done",
    image: pencil_checklist_neon,
  },
];

export function CarouselDemo({ onNavigate }) {
  const handleCardClick = (status) => {
    if (typeof onNavigate === "function") {
      onNavigate("board", status.id);
    }
  };

  return (
    <div className="d-panel w-full p-5">
      <div className="mb-3">
        <h2 className="serif text-3xl font-semibold">
          My Tasks
        </h2>
      </div>

      <Carousel className="mx-auto w-full max-w-5xl">
        <CarouselContent>
          {statuses.map((status) => (
            <CarouselItem key={status.id} className="basis-full">
              <div className="p-2">
                <Card className="overflow-hidden border border-[#a8386a]/40 bg-gradient-to-br from-[#6a1238] via-[#32121f] to-[#1a0b16] text-[#f7e6ee] shadow-lg">
                  <CardContent className="p-0">
                    <div className="grid min-h-[250px] grid-cols-1 items-center md:min-h-[280px] md:grid-cols-2">
                      <div className="flex h-full items-center justify-center p-3">
                        <img
                          src={status.image}
                          alt={status.title}
                          onError={(event) => {
                            console.error(
                              "Carousel image failed to load:",
                              status.image
                            );
                            event.currentTarget.style.visibility = "hidden";
                          }}
                          className="h-52 w-full object-contain transition-transform duration-500 hover:scale-105 md:h-64"
                        />
                      </div>

                      <div className="flex h-full flex-col items-center justify-center gap-10 p-10 md:items-start md:p-20">
                        <h2 className="serif text-4xl font-semibold md:text-5xl">
                          {status.title}
                        </h2>

                        <button
                          type="button"
                          onClick={() => handleCardClick(status)}
                          className="rounded-full border border-[#d98aab]/60 bg-[#a8386a]/20 px-8 py-2.5 text-base font-medium text-[#f7e6ee] transition-all duration-300 hover:bg-[#a8386a]/50 hover:shadow-[0_0_20px_rgba(197,117,149,0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d98aab]"
                        >
                          View Tasks
                        </button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>

        <CarouselPrevious />
        <CarouselNext />
      </Carousel>
    </div>
  );
}

export default CarouselDemo;
