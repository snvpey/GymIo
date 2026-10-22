package com.gymio.program;

import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.program.dto.CreateProgramRequest;
import com.gymio.program.dto.ProgramDayRequest;
import com.gymio.program.dto.ProgramDayResponse;
import com.gymio.program.dto.ProgramDetailResponse;
import com.gymio.program.dto.ProgramSummaryResponse;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import com.gymio.workout.WorkoutRepository;
import com.gymio.workout.WorkoutService;
import com.gymio.workout.dto.CreateOrUpdateWorkoutRequest;
import com.gymio.workout.dto.WorkoutDetailResponse;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sauvegarde d'un programme multi-jours (BESOIN.md section 42, KAN-75). Chaque jour devient un
 * workout normal créé via {@link WorkoutService#create}, qui vérifie déjà que chaque exercice est
 * visible par l'utilisateur : pas de validation dupliquée ici. Le tout est transactionnel, un jour
 * invalide annule le programme entier.
 */
@Service
public class ProgramService {

    private final ProgramRepository programRepository;
    private final ProgramDayRepository programDayRepository;
    private final WorkoutService workoutService;
    private final WorkoutRepository workoutRepository;
    private final UserRepository userRepository;

    public ProgramService(
            ProgramRepository programRepository,
            ProgramDayRepository programDayRepository,
            WorkoutService workoutService,
            WorkoutRepository workoutRepository,
            UserRepository userRepository) {
        this.programRepository = programRepository;
        this.programDayRepository = programDayRepository;
        this.workoutService = workoutService;
        this.workoutRepository = workoutRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public ProgramDetailResponse create(UUID userId, CreateProgramRequest request) {
        User owner = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));

        Program program = new Program();
        program.setOwnerUser(owner);
        program.setName(request.name().trim());
        program = programRepository.save(program);

        for (int dayIndex = 0; dayIndex < request.days().size(); dayIndex++) {
            ProgramDayRequest dayRequest = request.days().get(dayIndex);
            WorkoutDetailResponse workout = workoutService.create(
                    userId,
                    new CreateOrUpdateWorkoutRequest(
                            dayName(program.getName(), dayRequest.name(), dayIndex),
                            null,
                            request.estimatedDurationMinutes(),
                            dayRequest.exercises()));

            ProgramDay day = new ProgramDay();
            day.setProgram(program);
            day.setDayIndex(dayIndex);
            day.setWorkout(workoutRepository.getReferenceById(workout.id()));
            programDayRepository.save(day);
        }

        return toDetail(userId, program);
    }

    @Transactional(readOnly = true)
    public List<ProgramSummaryResponse> list(UUID userId) {
        return programRepository.findByOwnerUserIdOrderByCreatedAtDesc(userId).stream()
                .map(program -> new ProgramSummaryResponse(
                        program.getId(),
                        program.getName(),
                        (int) programDayRepository.countByProgramId(program.getId()),
                        program.getCreatedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public ProgramDetailResponse getDetail(UUID userId, UUID programId) {
        return toDetail(userId, requireOwnedProgram(userId, programId));
    }

    /**
     * Supprime le programme, pas ses workouts : ce sont des workouts normaux de l'utilisateur
     * (peut-être déjà lancés, avec des séances), il les supprime lui-même s'il le souhaite.
     */
    @Transactional
    public void delete(UUID userId, UUID programId) {
        Program program = requireOwnedProgram(userId, programId);
        programDayRepository.deleteByProgramId(program.getId());
        programRepository.delete(program);
    }

    static String dayName(String programName, String requestedName, int dayIndex) {
        if (requestedName != null && !requestedName.isBlank()) {
            return requestedName.trim();
        }
        return programName + " · Jour " + (dayIndex + 1);
    }

    private Program requireOwnedProgram(UUID userId, UUID programId) {
        return programRepository
                .findByIdAndOwnerUserId(programId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Program not found"));
    }

    private ProgramDetailResponse toDetail(UUID userId, Program program) {
        List<ProgramDayResponse> days = programDayRepository.findByProgramIdOrderByDayIndex(program.getId()).stream()
                .map(day -> new ProgramDayResponse(
                        day.getDayIndex(), workoutService.getDetail(userId, day.getWorkout().getId())))
                .toList();
        return new ProgramDetailResponse(program.getId(), program.getName(), days, program.getCreatedAt());
    }
}
