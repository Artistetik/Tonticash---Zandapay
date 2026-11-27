<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class MaintenanceMiddleware
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (file_exists(storage_path('framework/maintenance_mode'))) {
            return response()->json([
                'message' => 'L\'application est actuellement en maintenance pour mise à jour. Nous revenons dans quelques instants.',
                'status' => 'maintenance'
            ], 503);
        }

        return $next($request);
    }
}
