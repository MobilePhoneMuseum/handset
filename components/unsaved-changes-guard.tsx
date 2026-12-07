'use client';

import React from 'react';
import {Button} from '@/components/ui/button';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {useNavigationLock} from '@/hooks/use-navigation-lock';

/**
 * Asks before leaving a form with unsaved changes while `active`: in-app links show this dialog, and reloading or
 * closing the tab the browser's own prompt. Back isn't caught, as the form unlocks in place once saved.
 */
export function UnsavedChangesGuard({active, subject}: {
    active: boolean;
    /** What the form creates, e.g. "product". */
    subject: string;
}) {
    const lock = useNavigationLock(active, '/', {guardBack: false});

    return (
        <AlertDialog open={lock.leavePending} onOpenChange={(open) => !open && lock.stay()}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Discard this {subject}?</AlertDialogTitle>
                    <AlertDialogDescription>
                        The new {subject} has not been saved. Leaving now discards what you have entered.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel autoFocus>Keep editing</AlertDialogCancel>
                    <Button type="button" variant="destructive" onClick={lock.leave}>Discard &amp; leave</Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
