package repository

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
)

var defaultEmptyBoardScene = json.RawMessage(`{"elements":[],"appState":{},"files":{}}`)

type GroupBoardRepository interface {
	GetGroupBoard(ctx context.Context, groupID, requesterID uuid.UUID) (*model.GroupBoard, error)
	SaveGroupBoard(ctx context.Context, groupID, ownerID uuid.UUID, scene json.RawMessage) (*model.GroupBoard, error)
}

type pgGroupBoardRepository struct {
	pool *pgxpool.Pool
}

func NewGroupBoardRepository(pool *pgxpool.Pool) GroupBoardRepository {
	return &pgGroupBoardRepository{pool: pool}
}

func (r *pgGroupBoardRepository) GetGroupBoard(ctx context.Context, groupID, requesterID uuid.UUID) (*model.GroupBoard, error) {
	var ownerID uuid.UUID
	err := r.pool.QueryRow(ctx, `SELECT owner_id FROM learning_groups WHERE id = $1`, groupID).Scan(&ownerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrGroupNotFound
		}
		return nil, err
	}

	isOwner := ownerID == requesterID
	if !isOwner {
		var isMember bool
		err := r.pool.QueryRow(
			ctx,
			`SELECT EXISTS(SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2)`,
			groupID,
			requesterID,
		).Scan(&isMember)
		if err != nil {
			return nil, err
		}
		if !isMember {
			return nil, ErrGroupForbidden
		}
	}

	var sceneBytes []byte
	var version int64
	var updatedBy *uuid.UUID
	var updatedAt time.Time

	err = r.pool.QueryRow(
		ctx,
		`SELECT scene, version, updated_by, updated_at FROM group_boards WHERE group_id = $1`,
		groupID,
	).Scan(&sceneBytes, &version, &updatedBy, &updatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return &model.GroupBoard{
				GroupID: groupID,
				Scene:   defaultEmptyBoardScene,
				Version: 0,
				CanEdit: isOwner,
			}, nil
		}
		return nil, err
	}

	if len(sceneBytes) == 0 {
		sceneBytes = defaultEmptyBoardScene
	}

	return &model.GroupBoard{
		GroupID:   groupID,
		Scene:     json.RawMessage(sceneBytes),
		Version:   version,
		UpdatedBy: updatedBy,
		UpdatedAt: &updatedAt,
		CanEdit:   isOwner,
	}, nil
}

func (r *pgGroupBoardRepository) SaveGroupBoard(ctx context.Context, groupID, ownerID uuid.UUID, scene json.RawMessage) (*model.GroupBoard, error) {
	var actualOwner uuid.UUID
	err := r.pool.QueryRow(ctx, `SELECT owner_id FROM learning_groups WHERE id = $1`, groupID).Scan(&actualOwner)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrGroupNotFound
		}
		return nil, err
	}
	if actualOwner != ownerID {
		return nil, ErrGroupForbidden
	}

	payload := scene
	if len(payload) == 0 {
		payload = defaultEmptyBoardScene
	}

	var version int64
	var updatedAt time.Time
	err = r.pool.QueryRow(
		ctx,
		`INSERT INTO group_boards (group_id, scene, version, updated_by, updated_at)
		 VALUES ($1, $2::jsonb, 1, $3, NOW())
		 ON CONFLICT (group_id) DO UPDATE
		 SET scene = EXCLUDED.scene,
		     version = group_boards.version + 1,
		     updated_by = EXCLUDED.updated_by,
		     updated_at = NOW()
		 RETURNING version, updated_at`,
		groupID,
		[]byte(payload),
		ownerID,
	).Scan(&version, &updatedAt)
	if err != nil {
		return nil, err
	}

	return &model.GroupBoard{
		GroupID:   groupID,
		Scene:     payload,
		Version:   version,
		UpdatedBy: &ownerID,
		UpdatedAt: &updatedAt,
		CanEdit:   true,
	}, nil
}
