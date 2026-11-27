import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { User, Users } from "lucide-react";

interface CreatePlanModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreatePlanModal({ open, onOpenChange }: CreatePlanModalProps) {
  const navigate = useNavigate();

  const handleSelect = (type: "individual" | "group") => {
    onOpenChange(false);
    if (type === "individual") {
      navigate("/cotisations/create");
    } else {
      navigate("/tontines/create");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nouveau plan</DialogTitle>
          <DialogDescription>
            Que souhaitez-vous créer ?
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-4 py-4">
          <Button
            variant="outline"
            className="h-auto flex-col gap-3 py-8 hover:border-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/10 transition-all duration-300"
            onClick={() => handleSelect("individual")}
          >
            <User className="h-10 w-10 text-emerald-600 dark:text-emerald-400" />
            <div className="text-center">
              <p className="font-semibold text-foreground">Cotisation</p>
              <p className="text-xs text-muted-foreground mt-1">
                Épargnez seul à votre rythme
              </p>
            </div>
          </Button>
          <Button
            variant="outline"
            className="h-auto flex-col gap-3 py-8 hover:border-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/10 transition-all duration-300"
            onClick={() => handleSelect("group")}
          >
            <Users className="h-10 w-10 text-purple-600 dark:text-purple-400" />
            <div className="text-center">
              <p className="font-semibold text-foreground">Tontine</p>
              <p className="text-xs text-muted-foreground mt-1">
                Épargnez en groupe
              </p>
            </div>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
