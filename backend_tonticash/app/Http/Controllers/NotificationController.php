<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

class NotificationController extends Controller
{
    /**
     * Récupérer les notifications avec pagination et filtres
     * GET /api/notifications?page=1&per_page=20&type=success&is_read=false
     */
    public function index(Request $request)
    {
        $query = $request->user()->notifications();

        // Filtre par type (success, warning, error, info)
        if ($request->has('type') && $request->type !== 'all') {
            $query->where('type', $request->type);
        }

        // Filtre par statut de lecture
        if ($request->has('is_read')) {
            $isRead = filter_var($request->is_read, FILTER_VALIDATE_BOOLEAN);
            $query->where('is_read', $isRead);
        }

        // Tri par date (desc par défaut)
        $sortOrder = $request->get('sort', 'desc');
        $query->orderBy('created_at', $sortOrder);

        // Pagination (20 par défaut)
        $perPage = $request->get('per_page', 20);
        $perPage = min($perPage, 100); // Max 100 par page

        $notifications = $query->paginate($perPage);

        return response()->json($notifications);
    }

    public function markAsRead(Request $request, $id)
    {
        $notification = $request->user()->notifications()->findOrFail($id);
        $notification->update(['is_read' => true]);

        return response()->json(['message' => 'Notification marquée comme lue']);
    }

    public function markAllAsRead(Request $request)
    {
        $request->user()->notifications()->where('is_read', false)->update(['is_read' => true]);

        return response()->json(['message' => 'Toutes les notifications marquées comme lues']);
    }

    /**
     * Supprimer une notification
     * DELETE /api/notifications/{id}
     */
    public function destroy(Request $request, $id)
    {
        $notification = $request->user()->notifications()->findOrFail($id);
        $notification->delete();

        return response()->json(['message' => 'Notification supprimée']);
    }

    /**
     * Supprimer toutes les notifications lues
     * DELETE /api/notifications/read
     */
    public function deleteAllRead(Request $request)
    {
        $deletedCount = $request->user()->notifications()->where('is_read', true)->delete();

        return response()->json([
            'message' => 'Notifications lues supprimées',
            'count' => $deletedCount
        ]);
    }
}
